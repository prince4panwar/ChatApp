import { NextRequest, NextResponse } from "next/server";
import path from "node:path";
import { readFile } from "node:fs/promises";

import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MIME_BY_EXTENSION: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".csv": "text/csv; charset=utf-8",
  ".json": "application/json",
  ".zip": "application/zip",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx":
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

const uploadDir =
  process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  const me = await getCurrentUser();

  if (!me) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }

  const { name } = await params;

  if (!/^[A-Za-z0-9-]{8,64}\.[A-Za-z0-9]{2,5}$/.test(name)) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  const extension = path.extname(name).toLowerCase();
  const mime = MIME_BY_EXTENSION[extension];

  if (!mime) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  try {
    const buffer = await readFile(path.join(uploadDir, name));
    const isImage = mime.startsWith("image/");

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Content-Length": String(buffer.byteLength),
        "Content-Disposition": `${isImage ? "inline" : "attachment"}; filename="${name}"`,
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }
}
