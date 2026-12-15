import { NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth";
import User from "@/models/User";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const me = await getCurrentUser();

    if (!me) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
    }

    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id) || id === me._id) {
      return NextResponse.json({ message: "Invalid user" }, { status: 400 });
    }

    await connectDB();

    const target = await User.findById(id).select("_id");

    if (!target) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    const user = await User.findById(me._id).select("blockedUsers");
    const isBlocked = (user?.blockedUsers ?? []).some(
      (blockedId) => String(blockedId) === id
    );

    if (isBlocked) {
      await User.findByIdAndUpdate(me._id, { $pull: { blockedUsers: id } });
    } else {
      await User.findByIdAndUpdate(me._id, { $addToSet: { blockedUsers: id } });
    }

    return NextResponse.json({ blocked: !isBlocked }, { status: 200 });
  } catch (error) {
    console.error("BLOCK USER ERROR:", error);

    return NextResponse.json(
      { message: "Unable to update block status" },
      { status: 500 }
    );
  }
}
