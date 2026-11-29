import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { BLOB_MISSING_MESSAGE } from "@/lib/upload-mode";
import { blobEnabled, extensionFor, LOCAL_UPLOAD_DIR, LOCAL_UPLOAD_PREFIX, localUploadPath } from "@/lib/storage";

const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

// Development fallback used only when no Blob credentials are configured.
// Vercel's filesystem is read-only, so this is refused in production.
export async function POST(request: Request) {
  if (blobEnabled()) {
    return NextResponse.json(
      { error: "Vercel Blob est configuré : rechargez la page pour téléverser vers Blob." },
      { status: 409 },
    );
  }
  if (process.env.VERCEL) {
    return NextResponse.json({ error: BLOB_MISSING_MESSAGE }, { status: 503 });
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
