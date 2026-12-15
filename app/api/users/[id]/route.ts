import { NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import User from "@/models/User";

export const dynamic = "force-dynamic";

export async function GET(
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

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json({ message: "Invalid user" }, { status: 400 });
    }

    const user = await User.findById(id).select(
      "name email avatar bio isOnline lastSeen"
    );

    if (!user) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    return NextResponse.json(
      {
        user: {
          _id: String(user._id),
          name: user.name,
          email: user.email,
          avatar: user.avatar || "",
          bio: user.bio || "",
          isOnline: Boolean(user.isOnline),
          lastSeen: user.lastSeen ? new Date(user.lastSeen).toISOString() : null,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET USER ERROR:", error);

    return NextResponse.json(
      { message: "Unable to load that person" },
      { status: 500 }
    );
  }
}
