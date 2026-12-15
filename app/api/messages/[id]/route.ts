import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { isGroupAdmin, loadConversationForUser } from "@/lib/guards";
import { emitToUsers } from "@/lib/realtime";
import { serializeMessage } from "@/lib/serialize";
import Message from "@/models/Message";

export const dynamic = "force-dynamic";

const POPULATE = [
  { path: "senderId", select: "name email avatar bio" },
  {
    path: "replyTo",
    select: "text type deleted createdAt senderId attachments",
    populate: { path: "senderId", select: "name avatar" },
  },
];

async function loadMessage(messageId: string) {
  if (!mongoose.Types.ObjectId.isValid(messageId)) return null;

  return Message.findById(messageId);
}

async function serialized(messageId: string) {
  const doc = await Message.findById(messageId)
    .populate(POPULATE[0])
    .populate(POPULATE[1])
    .lean();

  return serializeMessage(doc);
}

// ============================================
// PATCH — Edit text, toggle a reaction, delete
// ============================================

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const me = await getCurrentUser();

    if (!me) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
    }

    await connectDB();

    const { id } = await params;
    const message = await loadMessage(id);

    if (!message) {
      return NextResponse.json({ message: "Message not found" }, { status: 404 });
    }

    const conversation = await loadConversationForUser(
      String(message.conversationId),
      me._id
    );

    if (!conversation) {
      return NextResponse.json({ message: "Not allowed" }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const isOwner = String(message.senderId) === me._id;

    if (body.action === "delete") {
      const canDelete =
        isOwner ||
        (conversation.isGroup && isGroupAdmin(conversation, me._id));

      if (!canDelete) {
        return NextResponse.json(
          { message: "You can't delete this message" },
          { status: 403 }
        );
      }

      message.deleted = true;
      message.text = "";
      message.attachments = [];
      message.reactions = [];
      await message.save();
    } else if (typeof body.reaction === "string") {
      const emoji = body.reaction.trim().slice(0, 12);

      if (!emoji) {
        return NextResponse.json({ message: "Invalid reaction" }, { status: 400 });
      }

      const meId = new mongoose.Types.ObjectId(me._id);

      const reactions = (message.reactions ?? []).map((reaction) => ({
        emoji: reaction.emoji,
        users: (reaction.users ?? []).map(String),
      }));

      const existing = reactions.find((reaction) => reaction.emoji === emoji);

      if (existing) {
        if (existing.users.includes(me._id)) {
          existing.users = existing.users.filter((userId) => userId !== me._id);
        } else {
          existing.users.push(me._id);
        }
      } else {
        reactions.push({ emoji, users: [me._id] });
      }

      message.set(
        "reactions",
        reactions
          .filter((reaction) => reaction.users.length > 0)
          .map((reaction) => ({
            emoji: reaction.emoji,
            users: reaction.users.map(
              (userId) => new mongoose.Types.ObjectId(userId)
            ),
          }))
      );

      if (!reactions.some((reaction) => reaction.users.length > 0)) {
        message.markModified("reactions");
      }

      void meId;
      await message.save();
    } else if (typeof body.text === "string") {
      if (!isOwner) {
        return NextResponse.json(
          { message: "You can only edit your own messages" },
          { status: 403 }
        );
      }

      if (message.deleted) {
        return NextResponse.json(
          { message: "Deleted messages can't be edited" },
          { status: 400 }
        );
      }

      const text = body.text.trim().slice(0, 4000);

      if (!text) {
        return NextResponse.json(
          { message: "Message cannot be empty" },
          { status: 400 }
        );
      }

      message.text = text;
      message.editedAt = new Date();
      await message.save();
    } else {
      return NextResponse.json({ message: "Nothing to update" }, { status: 400 });
    }

    const payload = await serialized(id);
    emitToUsers(conversation.participants, "message:update", payload);

    return NextResponse.json({ message: payload }, { status: 200 });
  } catch (error) {
    console.error("UPDATE MESSAGE ERROR:", error);

    return NextResponse.json(
      { message: "Unable to update message" },
      { status: 500 }
    );
  }
}

// ============================================
// DELETE — Soft delete
// ============================================

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const me = await getCurrentUser();

    if (!me) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
    }

    await connectDB();

    const { id } = await params;
    const message = await loadMessage(id);

    if (!message) {
      return NextResponse.json({ message: "Message not found" }, { status: 404 });
    }

    const conversation = await loadConversationForUser(
      String(message.conversationId),
      me._id
    );

    if (!conversation) {
      return NextResponse.json({ message: "Not allowed" }, { status: 403 });
    }

    const canDelete =
      String(message.senderId) === me._id ||
      (conversation.isGroup && isGroupAdmin(conversation, me._id));

    if (!canDelete) {
      return NextResponse.json(
        { message: "You can't delete this message" },
        { status: 403 }
      );
    }

    message.deleted = true;
    message.text = "";
    message.attachments = [];
    message.reactions = [];
    await message.save();

    const payload = await serialized(id);
    emitToUsers(conversation.participants, "message:update", payload);

    return NextResponse.json({ message: payload }, { status: 200 });
  } catch (error) {
    console.error("DELETE MESSAGE ERROR:", error);

    return NextResponse.json(
      { message: "Unable to delete message" },
      { status: 500 }
    );
  }
}
