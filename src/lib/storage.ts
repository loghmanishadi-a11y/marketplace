import "server-only";
import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { del } from "@vercel/blob";
import type { Photo } from "@/db/schema";
import type { UploadMode } from "./upload-mode";

export const LOCAL_UPLOAD_PREFIX = "/api/uploads/";
export const LOCAL_UPLOAD_DIR = path.join(/*turbopackIgnore: true*/ process.cwd(), ".uploads");

export function localUploadPath(name: string) {
  return path.join(/*turbopackIgnore: true*/ LOCAL_UPLOAD_DIR, path.basename(name));
}

const BLOB_TOKEN_PREFIX = "vercel_blob_rw_";

export type BlobConfig =
  | { kind: "token"; token: string; source: string }
  | { kind: "oidc"; storeId: string; source: string };

// Read on every call (never at module load) so the value always reflects the
// runtime environment of the deployment, not the build.
function env(name: string) {
  const value = process.env[name];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function findEnv(match: (name: string, value: string) => boolean) {
  for (const name of Object.keys(process.env).sort()) {
    const value = env(name);
    if (value && match(name, value)) return { name, value };
  }
  return undefined;
}

// Blob stores connected with a custom prefix expose `<PREFIX>_READ_WRITE_TOKEN`
// instead of `BLOB_READ_WRITE_TOKEN`; newer stores may only expose a store id
// (`BLOB_STORE_ID` / `<PREFIX>_STORE_ID`) used with Vercel OIDC.
export function blobConfig(): BlobConfig | null {
  const direct = env("BLOB_READ_WRITE_TOKEN");
  if (direct) return { kind: "token", token: direct, source: "BLOB_READ_WRITE_TOKEN" };

  const prefixed =
    findEnv((name, value) => name.endsWith("_READ_WRITE_TOKEN") && value.startsWith(BLOB_TOKEN_PREFIX)) ??
    findEnv((_, value) => value.startsWith(BLOB_TOKEN_PREFIX));
  if (prefixed) return { kind: "token", token: prefixed.value, source: prefixed.name };

  if (env("VERCEL")) {
    const storeId = env("BLOB_STORE_ID");
    if (storeId) return { kind: "oidc", storeId, source: "BLOB_STORE_ID" };
    const prefixedStore = findEnv((name, value) => name.endsWith("_STORE_ID") && value.startsWith("store_"));
    if (prefixedStore) return { kind: "oidc", storeId: prefixedStore.value, source: prefixedStore.name };
  }
  return null;
}

export function blobEnabled() {
  return blobConfig() !== null;
}

export function blobCommandOptions(config = blobConfig()) {
  if (!config) return {};
  return config.kind === "token" ? { token: config.token } : { storeId: config.storeId };
}

// Names (never values) of variables that look Blob-related, for diagnostics.
export function blobRelatedEnvNames() {
  return Object.keys(process.env)
    .filter((name) => /BLOB|_READ_WRITE_TOKEN$|_STORE_ID$/.test(name) || env(name)?.startsWith(BLOB_TOKEN_PREFIX))
    .sort();
}

export function uploadMode(): UploadMode {
  const config = blobConfig();
  if (config) return config.kind === "token" ? "blob" : "blob-presigned";
  return env("VERCEL") ? "unavailable" : "local";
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
    remote.length && blobEnabled() ? del(remote, blobCommandOptions()) : Promise.resolve(),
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
