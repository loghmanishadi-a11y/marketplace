import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { facebookConfigured, FB_STATE_COOKIE, loginUrl } from "@/lib/facebook";

export async function GET(request: NextRequest) {
  if (!facebookConfigured()) {
    return NextResponse.json({ error: "FACEBOOK_APP_ID / FACEBOOK_APP_SECRET non définis." }, { status: 500 });
  }
  const returnTo = request.nextUrl.searchParams.get("returnTo") ?? "/";
  const state = randomBytes(16).toString("hex");
  const res = NextResponse.redirect(loginUrl(request.nextUrl.origin, state));
  res.cookies.set(FB_STATE_COOKIE, JSON.stringify({ state, returnTo: returnTo.startsWith("/") ? returnTo : "/" }), {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
