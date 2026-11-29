import { NextResponse } from "next/server";
import { FB_SESSION_COOKIE } from "@/lib/facebook";

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(FB_SESSION_COOKIE);
  return res;
}
