import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode, FB_SESSION_COOKIE, FB_STATE_COOKIE, sealSession } from "@/lib/facebook";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const raw = request.cookies.get(FB_STATE_COOKIE)?.value;
  let saved: { state: string; returnTo: string } | null = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    saved = null;
  }
  const back = new URL(saved?.returnTo ?? "/", request.nextUrl.origin);

  const fail = (reason: string) => {
    back.searchParams.set("fb_error", reason);
    const res = NextResponse.redirect(back);
    res.cookies.delete(FB_STATE_COOKIE);
    return res;
  };

  if (params.get("error")) return fail(params.get("error_description") ?? params.get("error")!);
  if (!saved || saved.state !== params.get("state")) return fail("État OAuth invalide, réessayez.");
  const code = params.get("code");
  if (!code) return fail("Code d'autorisation manquant.");

  try {
    const session = await exchangeCode(code, request.nextUrl.origin);
    const res = NextResponse.redirect(back);
    res.cookies.delete(FB_STATE_COOKIE);
    res.cookies.set(FB_SESSION_COOKIE, sealSession(session), {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 55,
    });
    return res;
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Échec de la connexion Facebook.");
  }
}
