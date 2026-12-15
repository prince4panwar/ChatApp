import { NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import { loadConversationForUser } from "@/lib/guards";
import { emitToUsers } from "@/lib/realtime";
import Message from "@/models/Message";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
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

    const meId = new mongoose.Types.ObjectId(me._id);

    const result = await Message.updateMany(
      {
        conversationId: conversation._id,
        senderId: { $ne: meId },
        readBy: { $ne: meId },
      },
      { $addToSet: { readBy: meId, deliveredTo: meId } }
    );

    if (result.modifiedCount > 0) {
      emitToUsers(conversation.participants, "receipt:read", {
        conversationId: String(conversation._id),
        userId: me._id,
        at: new Date().toISOString(),
      });
    }

    return NextResponse.json({ read: true }, { status: 200 });
  } catch (error) {
    console.error("MARK READ ERROR:", error);

    return NextResponse.json(
      { message: "Unable to update read state" },
      { status: 500 }
    );
  }
}
