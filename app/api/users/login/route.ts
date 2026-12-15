import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";

import { connectDB } from "@/lib/db";
import { isValidEmail, normalizeEmail, setSessionCookie } from "@/lib/auth";
import User from "@/models/User";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await connectDB();

    const body = await request.json().catch(() => ({}));
    const email = normalizeEmail(body.email ?? "");
    const password = String(body.password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { message: "Email and password are required" },
        { status: 400 }
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json({ message: "Enter a valid email" }, { status: 400 });
    }

    const user = await User.findOne({ email }).select("+password");

    if (!user) {
      return NextResponse.json(
        { message: "Invalid email or password" },
        { status: 401 }
      );
    }

    const passwordMatches = await bcrypt.compare(password, user.password);

    if (!passwordMatches) {
      return NextResponse.json(
        { message: "Invalid email or password" },
        { status: 401 }
      );
    }

    await User.findByIdAndUpdate(user._id, {
      $set: { isOnline: true },
    });

    await setSessionCookie(String(user._id));

    return NextResponse.json(
      {
        message: "Signed in successfully",
        user: {
          _id: String(user._id),
          name: user.name,
          email: user.email,
          avatar: user.avatar || "",
          bio: user.bio || "",
          isOnline: true,
          lastSeen: new Date().toISOString(),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("LOGIN ERROR:", error);

    return NextResponse.json(
      {
        message: "Unable to sign in right now",
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
