import { NextRequest, NextResponse } from "next/server";

import { getCurrentUser, getCurrentUserDoc } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { emitToConversation } from "@/lib/realtime";
import Conversation from "@/models/Conversation";
import User from "@/models/User";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();

  if (!user) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }

  return NextResponse.json({ user }, { status: 200 });
}

export async function PATCH(request: NextRequest) {
  try {
    const me = await getCurrentUserDoc();

    if (!me) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const updates: Record<string, string> = {};

    if (typeof body.name === "string") {
      const name = body.name.trim();

      if (name.length < 2 || name.length > 50) {
        return NextResponse.json(
          { message: "Name must be between 2 and 50 characters" },
          { status: 400 }
        );
      }

      updates.name = name;
    }

    if (typeof body.bio === "string") {
      if (body.bio.length > 160) {
        return NextResponse.json(
          { message: "Status must be 160 characters or fewer" },
          { status: 400 }
        );
      }

      updates.bio = body.bio.trim();
    }

    if (typeof body.avatar === "string") {
      const avatar = body.avatar.trim();
      const isUploaded = avatar.startsWith("/api/files/");
      const isRemote = /^https?:\/\//i.test(avatar);

      if (avatar && !isUploaded && !isRemote) {
        return NextResponse.json({ message: "Invalid avatar" }, { status: 400 });
      }

      updates.avatar = avatar;
    }

    if (!Object.keys(updates).length) {
      return NextResponse.json({ message: "Nothing to update" }, { status: 400 });
    }

    await connectDB();

    const updated = await User.findByIdAndUpdate(
      me._id,
      { $set: updates },
      { new: true }
    );

    if (!updated) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    // Let open chats refresh names and avatars.
    const conversations = await Conversation.find({
      participants: me._id,
    }).select("_id");

    for (const conversation of conversations) {
      emitToConversation(conversation._id, "conversation:refresh", {
        conversationId: String(conversation._id),
      });
    }

    return NextResponse.json(
      {
        user: {
          _id: String(updated._id),
          name: updated.name,
          email: updated.email,
          avatar: updated.avatar || "",
          bio: updated.bio || "",
          isOnline: Boolean(updated.isOnline),
          lastSeen: updated.lastSeen
            ? new Date(updated.lastSeen).toISOString()
            : null,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("UPDATE PROFILE ERROR:", error);

    return NextResponse.json(
      { message: "Unable to update profile" },
      { status: 500 }
    );
  }
}
