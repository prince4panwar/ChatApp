import { NextRequest, NextResponse } from "next/server";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";

import { getCurrentUser } from "@/lib/auth";
import type { Attachment } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILES = 5;
const MAX_SIZE = 10 * 1024 * 1024;

const IMAGE_TYPES: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

const FILE_TYPES: Record<string, string> = {
  "application/pdf": ".pdf",
  "text/plain": ".txt",
  "text/csv": ".csv",
  "application/zip": ".zip",
  "application/json": ".json",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
  "application/vnd.ms-powerpoint": ".ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
};

const uploadDir =
  process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads");

export async function POST(request: NextRequest) {
  try {
    const me = await getCurrentUser();

    if (!me) {
      return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
    }

    const form = await request.formData().catch(() => null);

    if (!form) {
      return NextResponse.json(
        { message: "Expected multipart form data" },
        { status: 400 }
      );
    }

    const files = form
      .getAll("files")
      .filter((entry): entry is File => entry instanceof File)
      .slice(0, MAX_FILES);

    if (!files.length) {
      return NextResponse.json({ message: "No files received" }, { status: 400 });
    }

    await mkdir(uploadDir, { recursive: true });

    const attachments: Attachment[] = [];

    for (const file of files) {
      if (file.size <= 0) continue;

      if (file.size > MAX_SIZE) {
        return NextResponse.json(
          { message: `${file.name} is larger than 10 MB` },
          { status: 413 }
        );
      }

      const isImage = Boolean(IMAGE_TYPES[file.type]);
      const extension = IMAGE_TYPES[file.type] || FILE_TYPES[file.type];

      if (!extension) {
        return NextResponse.json(
          { message: `${file.name} is not a supported file type` },
          { status: 415 }
        );
      }

      const storedName = `${randomUUID()}${extension}`;
      const buffer = Buffer.from(await file.arrayBuffer());

      await writeFile(path.join(uploadDir, storedName), buffer);

      attachments.push({
        url: `/api/files/${storedName}`,
        name: file.name.slice(0, 120) || storedName,
        size: file.size,
        mime: file.type,
        kind: isImage ? "image" : "file",
      });
    }

    if (!attachments.length) {
      return NextResponse.json({ message: "No usable files" }, { status: 400 });
    }

    return NextResponse.json({ attachments }, { status: 201 });
  } catch (error) {
    console.error("UPLOAD ERROR:", error);

    return NextResponse.json({ message: "Upload failed" }, { status: 500 });
  }
}
