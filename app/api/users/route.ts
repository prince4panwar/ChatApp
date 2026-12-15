import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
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
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const filter: Record<string, unknown> = {
      _id: { $ne: new mongoose.Types.ObjectId(me._id) },
    };

    if (escaped) {
      filter.$or = [
        { name: { $regex: escaped, $options: "i" } },
        { email: { $regex: escaped, $options: "i" } },
      ];
    }

    const users = await User.find(filter)
      .select("name email avatar bio isOnline lastSeen blockedUsers")
      .sort({ name: 1 })
      .limit(query ? 20 : 60);

    const meDoc = await User.findById(me._id).select("blockedUsers");

    const blockedByMe = new Set((meDoc?.blockedUsers ?? []).map(String));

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
          blocked: blockedByMe.has(String(user._id)),
          blockedMe: (user.blockedUsers ?? []).some(
            (id) => String(id) === String(me._id)
          ),
        })),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET USERS ERROR:", error);

    return NextResponse.json(
      { message: "Unable to load people" },
      { status: 500 }
    );
  }
}
