import { NextResponse } from "next/server";

import { clearSessionCookie, getSessionUserId } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import User from "@/models/User";
import { emitToUsers } from "@/lib/realtime";

export const dynamic = "force-dynamic";

export async function POST() {
  const userId = await getSessionUserId();

  if (userId) {
    try {
      await connectDB();
      await User.findByIdAndUpdate(userId, {
        $set: { isOnline: false, lastSeen: new Date() },
      });

      emitToUsers([userId], "presence:update", {
        userId,
        isOnline: false,
        lastSeen: new Date().toISOString(),
      });
    } catch (error) {
      console.error("LOGOUT PRESENCE ERROR:", error);
    }
  }

  await clearSessionCookie();

  return NextResponse.json({ message: "Signed out" }, { status: 200 });
}
