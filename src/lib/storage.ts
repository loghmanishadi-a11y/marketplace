import "server-only";
import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { del } from "@vercel/blob";
import type { Photo } from "@/db/schema";

export const LOCAL_UPLOAD_PREFIX = "/api/uploads/";
export const LOCAL_UPLOAD_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), ".uploads");

export function localUploadPath(name: string) {
  return path.join(/*turbopackIgnore: true*/ LOCAL_UPLOAD_DIR, path.basename(name));
}

export function blobEnabled() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export function isLocalPhoto(photo: Photo) {
  return photo.url.startsWith(LOCAL_UPLOAD_PREFIX);
}

function localPath(photo: Photo) {
  return localUploadPath(photo.url);
}

export async function readPhoto(photo: Photo): Promise<{ bytes: Buffer; contentType: string }> {
  if (isLocalPhoto(photo)) {
    const bytes = await readFile(localPath(photo));
    return { bytes, contentType: photo.contentType ?? guessType(photo.url) };
  }
  const res = await fetch(photo.url);
  if (!res.ok) throw new Error(`Impossible de lire la photo ${photo.url} (${res.status})`);
  return {
    bytes: Buffer.from(await res.arrayBuffer()),
    contentType: res.headers.get("content-type") ?? photo.contentType ?? guessType(photo.url),
  };
}

export async function deletePhotos(photos: Photo[]) {
  const remote = photos.filter((p) => !isLocalPhoto(p)).map((p) => p.url);
  const local = photos.filter(isLocalPhoto);
  await Promise.allSettled([
    remote.length && blobEnabled() ? del(remote) : Promise.resolve(),
    ...local.map((p) => unlink(localPath(p))),
  ]);
}

export function guessType(name: string) {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  if (ext === ".heic") return "image/heic";
  return "image/jpeg";
}

export function extensionFor(contentType: string) {
  if (contentType.includes("png")) return "png";
  if (contentType.includes("webp")) return "webp";
  if (contentType.includes("gif")) return "gif";
  if (contentType.includes("heic")) return "heic";
  return "jpg";
}
