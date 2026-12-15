import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import {
  directMessageBlockReason,
  isGroupAdmin,
  loadConversationForUser,
} from "@/lib/guards";
import { emitToConversation, emitToUsers } from "@/lib/realtime";
import {
  clearedAtFor,
  linkify,
  serializeConversation,
  serializeMessage,
} from "@/lib/serialize";
import Conversation from "@/models/Conversation";
import Message from "@/models/Message";
import User from "@/models/User";

export const dynamic = "force-dynamic";

const USER_FIELDS = "name email avatar bio isOnline lastSeen blockedUsers";

// ==========================================
// GET — Conversation details, media and links
// ==========================================

export async function GET(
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
    const conversation = await loadConversationForUser(id, me._id);

    if (!conversation) {
      return NextResponse.json(
        { message: "Conversation not found" },
        { status: 404 }
      );
    }

    await conversation.populate("participants", USER_FIELDS);

    const clearedAt = clearedAtFor(conversation, me._id);
    const baseFilter: Record<string, unknown> = {
      conversationId: conversation._id,
      deleted: { $ne: true },
    };

    if (clearedAt) baseFilter.createdAt = { $gt: clearedAt };

    const [media, files, linkMessages] = await Promise.all([
      Message.find({ ...baseFilter, type: "image" })
        .populate("senderId", "name avatar")
        .sort({ createdAt: -1 })
        .limit(27),
      Message.find({ ...baseFilter, type: "file" })
        .populate("senderId", "name avatar")
        .sort({ createdAt: -1 })
        .limit(30),
      Message.find({ ...baseFilter, text: /https?:\/\// })
        .sort({ createdAt: -1 })
        .limit(40)
        .select("text createdAt _id"),
    ]);

    const links = linkMessages
      .flatMap((message) =>
        linkify(message.text).map((url) => ({
          url,
          messageId: String(message._id),
          createdAt: new Date(message.createdAt).toISOString(),
        }))
      )
      .slice(0, 24);

    const blockReason = await directMessageBlockReason(conversation, me._id);

    return NextResponse.json(
      {
        conversation: serializeConversation(conversation, me._id, {
          blocked: Boolean(blockReason),
        }),
        media: media.map(serializeMessage),
        files: files.map(serializeMessage),
        links,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET CONVERSATION ERROR:", error);

    return NextResponse.json(
      { message: "Unable to load conversation" },
      { status: 500 }
    );
  }
}

// ==========================================
// PATCH — Per-user settings and group admin
// ==========================================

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
    const conversation = await loadConversationForUser(id, me._id);

    if (!conversation) {
      return NextResponse.json(
        { message: "Conversation not found" },
        { status: 404 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const action = String(body.action || "");
    const meId = new mongoose.Types.ObjectId(me._id);
    const admin = isGroupAdmin(conversation, me._id);

    if (action === "pin" || action === "mute") {
      const field = action === "pin" ? "pinnedBy" : "mutedBy";
      const list = (conversation[field] ?? []).map(String);
      const active = list.includes(me._id);

      await Conversation.updateOne(
        { _id: conversation._id },
        active ? { $pull: { [field]: meId } } : { $addToSet: { [field]: meId } }
      );
    } else if (action === "rename") {
      if (!conversation.isGroup || !admin) {
        return NextResponse.json({ message: "Only admins can rename" }, { status: 403 });
      }

      const name = String(body.name ?? "").trim();

      if (name.length < 1 || name.length > 80) {
        return NextResponse.json({ message: "Invalid group name" }, { status: 400 });
      }

      await Conversation.updateOne({ _id: conversation._id }, { $set: { name } });
      emitToConversation(conversation._id, "conversation:refresh", {
        conversationId: String(conversation._id),
      });
    } else if (action === "addMembers") {
      if (!conversation.isGroup || !admin) {
        return NextResponse.json({ message: "Only admins can add people" }, { status: 403 });
      }

      const rawIds: unknown[] = Array.isArray(body.userIds)
        ? (body.userIds as unknown[])
        : [];

      const ids = rawIds
        .map((value) => String(value))
        .filter((value) => mongoose.Types.ObjectId.isValid(value));

      const existingIds = new Set(conversation.participants.map(String));
      const newIds = [
        ...new Set(ids.filter((value) => !existingIds.has(value))),
      ].slice(0, 25);

      if (!newIds.length) {
        return NextResponse.json({ message: "Nobody to add" }, { status: 400 });
      }

      const users = await User.find({ _id: { $in: newIds } }).select("_id").lean();

      if (users.length !== newIds.length) {
        return NextResponse.json({ message: "Invalid members" }, { status: 400 });
      }

      await Conversation.updateOne(
        { _id: conversation._id },
        {
          $addToSet: {
            participants: { $each: newIds.map((value) => new mongoose.Types.ObjectId(value)) },
          },
        }
      );

      emitToUsers(newIds, "conversation:new", { conversationId: id });
      emitToConversation(conversation._id, "conversation:refresh", {
        conversationId: id,
      });
    } else if (action === "removeMember") {
      const targetId = String(body.userId || "");

      if (!mongoose.Types.ObjectId.isValid(targetId)) {
        return NextResponse.json({ message: "Invalid member" }, { status: 400 });
      }

      if (targetId !== me._id) {
        if (!conversation.isGroup || !admin) {
          return NextResponse.json(
            { message: "Only admins can remove people" },
            { status: 403 }
          );
        }
      }

      await Conversation.updateOne(
        { _id: conversation._id },
        {
          $pull: {
            participants: new mongoose.Types.ObjectId(targetId),
            admins: new mongoose.Types.ObjectId(targetId),
          },
          $set: { [`clearedAt.${targetId}`]: new Date() },
        }
      );

      emitToUsers([targetId], "conversation:removed", { conversationId: id });
      emitToConversation(conversation._id, "conversation:refresh", {
        conversationId: id,
      });
    } else if (action === "leave") {
      const remaining = conversation.participants
        .map(String)
        .filter((participant) => participant !== me._id);

      if (!remaining.length) {
        await Message.deleteMany({ conversationId: conversation._id });
        await Conversation.deleteOne({ _id: conversation._id });
        emitToConversation(conversation._id, "conversation:deleted", {
          conversationId: id,
        });

        return NextResponse.json({ left: true }, { status: 200 });
      }

      const remainingAdmins = conversation.admins
        .map(String)
        .filter((adminId) => adminId !== me._id);

      await Conversation.updateOne(
        { _id: conversation._id },
        {
          $pull: {
            participants: meId,
            admins: meId,
            pinnedBy: meId,
            mutedBy: meId,
          },
        }
      );

      if (
        conversation.isGroup &&
        admin &&
        !remainingAdmins.length &&
        remaining.length
      ) {
        await Conversation.updateOne(
          { _id: conversation._id },
          { $addToSet: { admins: new mongoose.Types.ObjectId(remaining[0]) } }
        );
      }

      emitToConversation(conversation._id, "conversation:refresh", {
        conversationId: id,
      });

      return NextResponse.json({ left: true }, { status: 200 });
    } else if (action === "clear") {
      await Conversation.updateOne(
        { _id: conversation._id },
        { $set: { [`clearedAt.${me._id}`]: new Date() } }
      );

      await Message.updateMany(
        { conversationId: conversation._id, readBy: { $ne: meId } },
        { $addToSet: { readBy: meId } }
      );

      return NextResponse.json({ cleared: true }, { status: 200 });
    } else {
      return NextResponse.json({ message: "Unknown action" }, { status: 400 });
    }

    const updated = await Conversation.findById(conversation._id).populate(
      "participants",
      USER_FIELDS
    );

    return NextResponse.json(
      { conversation: serializeConversation(updated, me._id) },
      { status: 200 }
    );
  } catch (error) {
    console.error("UPDATE CONVERSATION ERROR:", error);

    return NextResponse.json(
      { message: "Unable to update conversation" },
      { status: 500 }
    );
  }
}

// ==========================================
// DELETE — Hide for me, or remove for everyone
// ==========================================

export async function DELETE(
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
    const conversation = await loadConversationForUser(id, me._id);

    if (!conversation) {
      return NextResponse.json(
        { message: "Conversation not found" },
        { status: 404 }
      );
    }

    const forEveryone =
      request.nextUrl.searchParams.get("forEveryone") === "1";

    if (
      forEveryone &&
      conversation.isGroup &&
      !isGroupAdmin(conversation, me._id)
    ) {
      return NextResponse.json(
        { message: "Only admins can delete this group" },
        { status: 403 }
      );
    }

    if (forEveryone) {
      const participants = conversation.participants.map(String);

      await Message.deleteMany({ conversationId: conversation._id });
      await Conversation.deleteOne({ _id: conversation._id });

      emitToConversation(conversation._id, "conversation:deleted", {
        conversationId: id,
      });
      emitToUsers(participants, "conversation:deleted", { conversationId: id });

      return NextResponse.json({ deleted: true }, { status: 200 });
    }

    const meId = new mongoose.Types.ObjectId(me._id);

    await Conversation.updateOne(
      { _id: conversation._id },
      {
        $addToSet: { hiddenFor: meId },
        $set: { [`clearedAt.${me._id}`]: new Date() },
      }
    );

    await Message.updateMany(
      { conversationId: conversation._id, readBy: { $ne: meId } },
      { $addToSet: { readBy: meId } }
    );

    return NextResponse.json({ deleted: true }, { status: 200 });
  } catch (error) {
    console.error("DELETE CONVERSATION ERROR:", error);

    return NextResponse.json(
      { message: "Unable to delete conversation" },
      { status: 500 }
    );
  }
}
