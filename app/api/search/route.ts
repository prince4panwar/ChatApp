import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { serializeConversation, serializeMessage } from "@/lib/serialize";
import Conversation from "@/models/Conversation";
import Message from "@/models/Message";
import User from "@/models/User";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const me = await getCurrentUser();

    if (!me) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
    }

    await connectDB();

    const query = (request.nextUrl.searchParams.get("q") || "").trim();

    if (!query) {
      return NextResponse.json(
        { users: [], conversations: [], messages: [] },
        { status: 200 }
      );
    }

    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const meId = new mongoose.Types.ObjectId(me._id);

    const [conversations, users] = await Promise.all([
      Conversation.find({ participants: meId, hiddenFor: { $ne: meId } })
        .populate("participants", "name email avatar bio isOnline lastSeen")
        .lean(),
      User.find({
        _id: { $ne: meId },
        $or: [
          { name: { $regex: escaped, $options: "i" } },
          { email: { $regex: escaped, $options: "i" } },
        ],
      })
        .select("name email avatar bio isOnline lastSeen")
        .limit(8)
        .lean(),
    ]);

    const lower = query.toLowerCase();

    const matchedConversations = conversations
      .filter((conversation) => {
        const title = conversation.isGroup
          ? conversation.name || ""
          : (conversation.participants as unknown as { name: string }[])
              .filter((participant) => String(participant) !== me._id)
              .map((participant) => participant.name)
              .join(" ");

        return title.toLowerCase().includes(lower);
      })
      .slice(0, 8)
      .map((conversation) => serializeConversation(conversation, me._id));

    const matchedMessages = await Message.find({
      conversationId: { $in: conversations.map((c) => c._id) },
      text: { $regex: escaped, $options: "i" },
      deleted: { $ne: true },
    })
      .populate("senderId", "name email avatar")
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();

    const conversationMap = new Map(
      conversations.map((conversation) => [
        String(conversation._id),
        serializeConversation(conversation, me._id),
      ])
    );

    return NextResponse.json(
      {
        users: users.map((user) => ({
          _id: String(user._id),
          name: user.name,
          email: user.email,
          avatar: user.avatar || "",
          bio: user.bio || "",
          isOnline: Boolean(user.isOnline),
          lastSeen: user.lastSeen ? new Date(user.lastSeen).toISOString() : null,
        })),
        conversations: matchedConversations,
        messages: matchedMessages.map((message) => ({
          ...serializeMessage(message),
          conversation:
            conversationMap.get(String(message.conversationId)) || null,
        })),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("SEARCH ERROR:", error);

    return NextResponse.json({ message: "Search failed" }, { status: 500 });
  }
}
