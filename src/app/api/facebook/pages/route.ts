import { NextResponse } from "next/server";
import { facebookConfigured, getFacebookSession, listPages } from "@/lib/facebook";
import { jsonError } from "@/lib/http";

export async function GET() {
  if (!facebookConfigured()) return NextResponse.json({ configured: false, connected: false, pages: [] });
  const session = await getFacebookSession();
  if (!session) return NextResponse.json({ configured: true, connected: false, pages: [] });
  try {
    const pages = await listPages(session);
    return NextResponse.json({
      configured: true,
      connected: true,
      user: { name: session.name },
      pages: pages.map(({ id, name, canPost }) => ({ id, name, canPost })),
    });
  } catch (error) {
    return jsonError(error, 502);
  }
}
