import "server-only";
import { cookies } from "next/headers";
import type { Photo } from "@/db/schema";
import { seal, unseal } from "./seal";
import { extensionFor, readPhoto } from "./storage";

export const FB_SESSION_COOKIE = "fb_session";
export const FB_STATE_COOKIE = "fb_oauth_state";

// pages_show_list: list managed Pages; pages_manage_posts + pages_read_engagement: publish to them.
export const FB_SCOPES = ["pages_show_list", "pages_manage_posts", "pages_read_engagement"];

export type FacebookSession = {
  userId: string;
  name: string;
  accessToken: string;
  expiresAt: number | null;
};

export type FacebookPage = {
  id: string;
  name: string;
  accessToken: string;
  canPost: boolean;
};

export function graphVersion() {
  return process.env.FACEBOOK_GRAPH_VERSION ?? "v23.0";
}

function graphUrl(pathname: string) {
  return `https://graph.facebook.com/${graphVersion()}/${pathname.replace(/^\//, "")}`;
}

export function facebookConfigured() {
  return Boolean(process.env.FACEBOOK_APP_ID && process.env.FACEBOOK_APP_SECRET);
}

export function redirectUri(origin: string) {
  return `${process.env.APP_URL ?? origin}/api/facebook/callback`;
}

type GraphError = { error?: { message: string; type?: string; code?: number } };

async function graph<T>(pathname: string, init?: RequestInit & { query?: Record<string, string> }): Promise<T> {
  const url = new URL(graphUrl(pathname));
  for (const [k, v] of Object.entries(init?.query ?? {})) url.searchParams.set(k, v);
  const res = await fetch(url, { ...init, cache: "no-store" });
  const json = (await res.json()) as T & GraphError;
  if (!res.ok || json.error) {
    throw new Error(`Facebook Graph API : ${json.error?.message ?? res.statusText}`);
  }
  return json;
}

export function loginUrl(origin: string, state: string) {
  const url = new URL(`https://www.facebook.com/${graphVersion()}/dialog/oauth`);
  url.searchParams.set("client_id", process.env.FACEBOOK_APP_ID!);
  url.searchParams.set("redirect_uri", redirectUri(origin));
  url.searchParams.set("state", state);
  url.searchParams.set("scope", FB_SCOPES.join(","));
  url.searchParams.set("response_type", "code");
  return url.toString();
}

export async function exchangeCode(code: string, origin: string): Promise<FacebookSession> {
  const short = await graph<{ access_token: string }>("oauth/access_token", {
    query: {
      client_id: process.env.FACEBOOK_APP_ID!,
      client_secret: process.env.FACEBOOK_APP_SECRET!,
      redirect_uri: redirectUri(origin),
      code,
    },
  });
  // Long-lived user token (~60 days); Page tokens derived from it don't expire.
  const long = await graph<{ access_token: string; expires_in?: number }>("oauth/access_token", {
    query: {
      grant_type: "fb_exchange_token",
      client_id: process.env.FACEBOOK_APP_ID!,
      client_secret: process.env.FACEBOOK_APP_SECRET!,
      fb_exchange_token: short.access_token,
    },
  });
  const me = await graph<{ id: string; name: string }>("me", {
    query: { fields: "id,name", access_token: long.access_token },
  });
  return {
    userId: me.id,
    name: me.name,
    accessToken: long.access_token,
    expiresAt: long.expires_in ? Date.now() + long.expires_in * 1000 : null,
  };
}

export async function getFacebookSession(): Promise<FacebookSession | null> {
  const store = await cookies();
  const session = unseal<FacebookSession>(store.get(FB_SESSION_COOKIE)?.value);
  if (!session) return null;
  if (session.expiresAt && session.expiresAt < Date.now()) return null;
  return session;
}

export function sealSession(session: FacebookSession) {
  return seal(session);
}

export async function listPages(session: FacebookSession): Promise<FacebookPage[]> {
  const res = await graph<{ data: { id: string; name: string; access_token: string; tasks?: string[] }[] }>(
    "me/accounts",
    { query: { fields: "id,name,access_token,tasks", limit: "100", access_token: session.accessToken } },
  );
  return res.data.map((p) => ({
    id: p.id,
    name: p.name,
    accessToken: p.access_token,
    canPost: !p.tasks || p.tasks.includes("CREATE_CONTENT") || p.tasks.includes("MANAGE"),
  }));
}

async function uploadUnpublishedPhoto(page: FacebookPage, photo: Photo, index: number) {
  const { bytes, contentType } = await readPhoto(photo);
  const form = new FormData();
  form.set("published", "false");
  form.set("access_token", page.accessToken);
  form.set("source", new Blob([new Uint8Array(bytes)], { type: contentType }), `photo-${index + 1}.${extensionFor(contentType)}`);
  const res = await graph<{ id: string }>(`${page.id}/photos`, { method: "POST", body: form });
  return res.id;
}

/** Uploads photos as unpublished Page photos, then creates one feed post that attaches them all. */
export async function publishToPage(page: FacebookPage, message: string, photos: Photo[]) {
  const mediaIds: string[] = [];
  for (const [i, photo] of photos.slice(0, 10).entries()) {
    mediaIds.push(await uploadUnpublishedPhoto(page, photo, i));
  }
  const body = new URLSearchParams({ message, access_token: page.accessToken });
  mediaIds.forEach((id, i) => body.set(`attached_media[${i}]`, JSON.stringify({ media_fbid: id })));
  const post = await graph<{ id: string }>(`${page.id}/feed`, { method: "POST", body });
  return { postId: post.id, url: `https://www.facebook.com/${post.id}` };
}
