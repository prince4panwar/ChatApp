import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  directMessageBlockReason,
  loadConversationForUser,
} from "@/lib/guards";
import { emitToUsers } from "@/lib/realtime";
import {
  clearedAtFor,
  messagePreviewText,
  serializeMessage,
  toAttachment,
} from "@/lib/serialize";
import type { Attachment } from "@/lib/types";
import Conversation from "@/models/Conversation";
import Message from "@/models/Message";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 40;
const MAX_ATTACHMENTS = 5;

function sanitizeAttachments(input: unknown): Attachment[] {
  if (!Array.isArray(input)) return [];

  return input
    .slice(0, MAX_ATTACHMENTS)
    .map(toAttachment)
    .filter((attachment) => attachment.url.startsWith("/api/files/"));
}

const MESSAGE_POPULATE = [
  { path: "senderId", select: "name email avatar bio" },
  {
    path: "replyTo",
    select: "text type deleted createdAt senderId attachments",
    populate: { path: "senderId", select: "name avatar" },
  },
];

// ============================================
// GET — Paginated conversation history
// ============================================

export async function GET(request: NextRequest) {
  try {
    const me = await getCurrentUser();

    if (!me) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
    }

    await connectDB();

    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId") || "";
    const before = searchParams.get("before");
    const limit = Math.min(
      Math.max(Number(searchParams.get("limit") || PAGE_SIZE), 1),
      100
    );

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return NextResponse.json(
        { message: "Invalid conversationId" },
        { status: 400 }
      );
    }

    const conversation = await loadConversationForUser(conversationId, me._id);

    if (!conversation) {
      return NextResponse.json(
        { message: "Conversation not found" },
        { status: 404 }
      );
    }

    const clearedAt = clearedAtFor(conversation, me._id);
    const range: Record<string, Date> = {};

    if (clearedAt) range.$gt = clearedAt;
    if (before && !Number.isNaN(new Date(before).getTime())) {
      range.$lt = new Date(before);
    }

    const filter: Record<string, unknown> = {
      conversationId: conversation._id,
    };

    if (Object.keys(range).length) filter.createdAt = range;

    const docs = await Message.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate(MESSAGE_POPULATE[0])
      .populate(MESSAGE_POPULATE[1])
      .lean();

    const messages = docs.map(serializeMessage).reverse();
    const blockReason = await directMessageBlockReason(conversation, me._id);

    return NextResponse.json(
      {
        messages,
        hasMore: docs.length === limit,
        blocked: Boolean(blockReason),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET MESSAGES ERROR:", error);

    return NextResponse.json(
      { message: "Unable to load messages" },
      { status: 500 }
    );
  }
}

// ============================================
// POST — Send a message
// ============================================

export async function POST(request: NextRequest) {
  try {
    const me = await getCurrentUser();

    if (!me) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
    }

    await connectDB();

    const body = await request.json().catch(() => ({}));
    const conversationId = String(body.conversationId || "");

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return NextResponse.json(
        { message: "Invalid conversationId" },
        { status: 400 }
      );
    }

    const conversation = await loadConversationForUser(conversationId, me._id);

    if (!conversation) {
      return NextResponse.json(
        { message: "Conversation not found" },
        { status: 404 }
      );
    }

    const blockReason = await directMessageBlockReason(conversation, me._id);

    if (blockReason) {
      return NextResponse.json({ message: blockReason }, { status: 403 });
    }

    const text = String(body.text ?? "").trim().slice(0, 4000);
    const attachments = sanitizeAttachments(body.attachments);

    if (!text && !attachments.length) {
      return NextResponse.json(
        { message: "Message cannot be empty" },
        { status: 400 }
      );
    }

    let replyTo: mongoose.Types.ObjectId | null = null;

    if (body.replyTo && mongoose.Types.ObjectId.isValid(String(body.replyTo))) {
      const parent = await Message.findOne({
        _id: body.replyTo,
        conversationId: conversation._id,
      }).select("_id");

      replyTo = parent ? parent._id : null;
    }

    const meId = new mongoose.Types.ObjectId(me._id);

    const type = attachments.length
      ? attachments.every((attachment) => attachment.kind === "image")
        ? "image"
        : "file"
      : "text";

    const message = await Message.create({
      conversationId: conversation._id,
      senderId: meId,
      text,
      type,
      attachments,
      replyTo,
      reactions: [],
      readBy: [meId],
      deliveredTo: [meId],
      clientId: String(body.clientId || "").slice(0, 64),
    });

    await Conversation.updateOne(
      { _id: conversation._id },
      {
        $set: {
          lastMessage: messagePreviewText({
            text,
            type,
            attachments,
          }).slice(0, 140),
          lastMessageSenderId: meId,
          lastMessageType: type,
          lastMessageAt: message.createdAt,
          hiddenFor: [],
        },
      }
    );

    const populated = await Message.findById(message._id)
      .populate(MESSAGE_POPULATE[0])
      .populate(MESSAGE_POPULATE[1])
      .lean();

    const payload = serializeMessage(populated);

    // Every socket joins its own user room, so participants get the message
    // even before they open the conversation.
    emitToUsers(conversation.participants, "message:new", payload);

    return NextResponse.json({ message: payload }, { status: 201 });
  } catch (error) {
    console.error("SEND MESSAGE ERROR:", error);

    return NextResponse.json(
      { message: "Unable to send message" },
      { status: 500 }
    );
  }
}
