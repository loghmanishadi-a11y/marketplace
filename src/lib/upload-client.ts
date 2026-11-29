"use client";

import { upload, uploadPresigned } from "@vercel/blob/client";
import type { Photo } from "@/db/schema";
import { BLOB_MISSING_MESSAGE, type UploadMode } from "./upload-mode";

export const ACCEPTED_TYPES = "image/jpeg,image/png,image/webp";

export async function uploadPhoto(file: File, mode: UploadMode, onProgress?: (pct: number) => void): Promise<Photo> {
  if (mode === "unavailable") throw new Error(BLOB_MISSING_MESSAGE);

  if (mode === "blob" || mode === "blob-presigned") {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").toLowerCase();
    const send = mode === "blob" ? upload : uploadPresigned;
    const blob = await send(`listings/${safeName}`, file, {
      access: "public",
      handleUploadUrl: "/api/blob/upload",
      contentType: file.type,
      onUploadProgress: (e) => onProgress?.(e.percentage),
    });
    return { url: blob.url, pathname: blob.pathname, contentType: blob.contentType };
  }

  const form = new FormData();
  form.set("file", file);
  const res = await fetch("/api/upload-local", { method: "POST", body: form });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Échec du téléversement");
  onProgress?.(100);
  return json as Photo;
}
