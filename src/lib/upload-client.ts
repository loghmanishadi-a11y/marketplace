"use client";

import { upload } from "@vercel/blob/client";
import type { Photo } from "@/db/schema";

export const ACCEPTED_TYPES = "image/jpeg,image/png,image/webp";

export async function uploadPhoto(file: File, useBlob: boolean, onProgress?: (pct: number) => void): Promise<Photo> {
  if (useBlob) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, "-").toLowerCase();
    const blob = await upload(`listings/${safeName}`, file, {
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
