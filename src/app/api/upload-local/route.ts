import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { blobEnabled, extensionFor, LOCAL_UPLOAD_DIR, LOCAL_UPLOAD_PREFIX, localUploadPath } from "@/lib/storage";

const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

// Development fallback used only when BLOB_READ_WRITE_TOKEN is not set.
// Vercel's filesystem is read-only, so this is refused in production.
export async function POST(request: Request) {
  if (blobEnabled() || process.env.VERCEL) {
    return NextResponse.json({ error: "Stockage local désactivé : utilisez Vercel Blob." }, { status: 400 });
  }
  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new Error("Fichier manquant.");
    if (!ALLOWED.includes(file.type)) throw new Error(`Type non supporté : ${file.type}`);
    await mkdir(LOCAL_UPLOAD_DIR, { recursive: true });
    const name = `${randomUUID()}.${extensionFor(file.type)}`;
    await writeFile(localUploadPath(name), Buffer.from(await file.arrayBuffer()));
    return NextResponse.json({ url: `${LOCAL_UPLOAD_PREFIX}${name}`, pathname: name, contentType: file.type });
  } catch (error) {
    return jsonError(error, 400);
  }
}
