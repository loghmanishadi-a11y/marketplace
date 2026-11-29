import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/http";
import { getListing, runAnalysis } from "@/lib/listings";

export const maxDuration = 60;

const bodySchema = z.object({ hint: z.string().max(500).optional() });

export async function POST(request: Request, ctx: RouteContext<"/api/listings/[id]/analyze">) {
  const { id } = await ctx.params;
  try {
    const listing = await getListing(id);
    if (!listing) return NextResponse.json({ error: "Annonce introuvable" }, { status: 404 });
    const { hint } = bodySchema.parse(await request.json().catch(() => ({})));
    return NextResponse.json(await runAnalysis(listing, hint));
  } catch (error) {
    return jsonError(error);
  }
}
