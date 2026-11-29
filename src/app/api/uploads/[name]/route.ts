import { readFile } from "node:fs/promises";
import { guessType, localUploadPath } from "@/lib/storage";

// Serves photos stored by the local development fallback (see /api/upload-local).
export async function GET(_request: Request, ctx: RouteContext<"/api/uploads/[name]">) {
  const { name } = await ctx.params;
  try {
    const bytes = await readFile(localUploadPath(name));
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": guessType(name), "Cache-Control": "private, max-age=3600" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
