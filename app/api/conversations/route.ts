import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { emitToUsers } from "@/lib/realtime";
import { serializeConversation } from "@/lib/serialize";
import Conversation from "@/models/Conversation";
import Message from "@/models/Message";
import User from "@/models/User";

export const dynamic = "force-dynamic";

const USER_FIELDS = "name email avatar bio isOnline lastSeen blockedUsers";

// ==========================================
// GET — Conversations for the signed in user
// ==========================================

export async function GET(request: NextRequest) {
  try {
    const me = await getCurrentUser();

    if (!me) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
    }

    await connectDB();

    const meId = new mongoose.Types.ObjectId(me._id);

    const conversations = await Conversation.find({
      participants: meId,
      hiddenFor: { $ne: meId },
    })
      .populate("participants", USER_FIELDS)
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .lean();

    const ids = conversations.map((conversation) => conversation._id);

    const unreadCounts = new Map<string, number>();

    if (ids.length) {
      const aggregated = await Message.aggregate<{ _id: unknown; count: number }>([
        {
          $match: {
            conversationId: { $in: ids },
            senderId: { $ne: meId },
            readBy: { $ne: meId },
            deleted: { $ne: true },
          },
        },
        { $group: { _id: "$conversationId", count: { $sum: 1 } } },
      ]);

      for (const entry of aggregated) {
        unreadCounts.set(String(entry._id), entry.count);
      }
    }

    // Block relationships for direct conversations.
    const participantIds = new Set<string>();
    conversations.forEach((conversation) => {
      (conversation.participants as unknown as { _id: unknown }[]).forEach(
        (participant) => participantIds.add(String(participant._id))
      );
    });

    const users = await User.find({
      _id: { $in: [...participantIds] },
    })
      .select("blockedUsers")
      .lean();

    const blockedMap = new Map<string, string[]>(
      users.map((user) => [String(user._id), (user.blockedUsers ?? []).map(String)])
    );

    const myBlocked = new Set(blockedMap.get(me._id) ?? []);

    const query = (request.nextUrl.searchParams.get("q") || "")
      .trim()
      .toLowerCase();

    const serialized = conversations
      .map((conversation) => {
        const participants = conversation.participants as unknown as {
          _id: unknown;
          name: string;
        }[];

        const isGroup =
          Boolean(conversation.isGroup) || participants.length > 2;

        const otherId = participants
          .map((participant) => String(participant._id))
          .find((id) => id !== me._id);

        const blocked = !isGroup
          ? Boolean(
              (otherId && myBlocked.has(otherId)) ||
                (otherId && blockedMap.get(otherId)?.includes(me._id))
            )
          : false;

        return serializeConversation(conversation, me._id, {
          unreadCount: unreadCounts.get(String(conversation._id)) ?? 0,
          blocked,
        });
      })
      .filter((conversation) => {
        if (!query) return true;

        const title = conversation.isGroup
          ? conversation.name
          : conversation.participants.find((p) => p._id !== me._id)?.name ?? "";

        return (
          title.toLowerCase().includes(query) ||
          conversation.lastMessage.toLowerCase().includes(query)
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;

        const aTime = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
        const bTime = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;

        return bTime - aTime;
      });

    return NextResponse.json({ conversations: serialized }, { status: 200 });
  } catch (error) {
    console.error("GET CONVERSATIONS ERROR:", error);

    return NextResponse.json(
      { message: "Unable to load conversations" },
      { status: 500 }
    );
  }
}

// ==========================================
// POST — Create (or reuse) a conversation
// ==========================================

export async function POST(request: NextRequest) {
  try {
    const me = await getCurrentUser();

    if (!me) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
    }

    await connectDB();

    const body = await request.json().catch(() => ({}));

    const incoming: unknown[] = Array.isArray(body.participants)
      ? body.participants
      : [];

    const uniqueIds = [
      ...new Set(
        [...incoming.map(String), me._id].filter((id) =>
          mongoose.Types.ObjectId.isValid(id)
        )
      ),
    ];

    if (uniqueIds.length < 2) {
      return NextResponse.json(
        { message: "Pick at least one other person" },
        { status: 400 }
      );
    }

    if (uniqueIds.length > 50) {
      return NextResponse.json(
        { message: "A conversation supports up to 50 people" },
        { status: 400 }
      );
    }

    const objectIds = uniqueIds.map((id) => new mongoose.Types.ObjectId(id));

    const users = await User.find({ _id: { $in: objectIds } })
      .select("_id blockedUsers")
      .lean();

    if (users.length !== objectIds.length) {
      return NextResponse.json(
        { message: "One or more people do not exist" },
        { status: 404 }
      );
    }

    const isGroup = uniqueIds.length > 2;
    const name = String(body.name ?? "").trim().slice(0, 80);

    if (isGroup && !name) {
      return NextResponse.json(
        { message: "Give the group a name" },
        { status: 400 }
      );
    }

    const meDoc = users.find((user) => String(user._id) === me._id);
    const myBlocked = new Set((meDoc?.blockedUsers ?? []).map(String));

    if (!isGroup) {
      const otherId = uniqueIds.find((id) => id !== me._id)!;
      const other = users.find((user) => String(user._id) === otherId);

      if (
        myBlocked.has(otherId) ||
        (other?.blockedUsers ?? []).some((id) => String(id) === me._id)
      ) {
        return NextResponse.json(
          { message: "You can't start a conversation with this person" },
          { status: 403 }
        );
      }
    }

    // Reuse an existing conversation instead of creating duplicates.
    const existing = await Conversation.findOne(
      isGroup
        ? { isGroup: true, participants: { $all: objectIds, $size: objectIds.length } }
        : { isGroup: { $ne: true }, participants: { $all: objectIds, $size: 2 } }
    );

    if (existing) {
      await Conversation.updateOne(
        { _id: existing._id },
        { $pull: { hiddenFor: new mongoose.Types.ObjectId(me._id) } }
      );

      const populated = await Conversation.findById(existing._id).populate(
        "participants",
        USER_FIELDS
      );

      return NextResponse.json(
        {
          conversation: serializeConversation(populated, me._id),
          existing: true,
        },
        { status: 200 }
      );
    }

    const conversation = await Conversation.create({
      participants: objectIds,
      admins: isGroup ? [new mongoose.Types.ObjectId(me._id)] : [],
      isGroup,
      name: isGroup ? name : "",
      createdBy: new mongoose.Types.ObjectId(me._id),
      lastMessage: "",
      lastMessageAt: null,
    });

    const populated = await Conversation.findById(conversation._id).populate(
      "participants",
      USER_FIELDS
    );

    const payload = serializeConversation(populated, me._id);

    emitToUsers(uniqueIds, "conversation:new", { conversation: payload });

    return NextResponse.json({ conversation: payload }, { status: 201 });
  } catch (error) {
    console.error("CREATE CONVERSATION ERROR:", error);

    return NextResponse.json(
      { message: "Unable to create conversation" },
      { status: 500 }
    );
  }
}
