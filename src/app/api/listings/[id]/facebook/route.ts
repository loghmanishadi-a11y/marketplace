import { NextResponse } from "next/server";
import { z } from "zod";
import { getFacebookSession, listPages, publishToPage } from "@/lib/facebook";
import { jsonError } from "@/lib/http";
import { facebookPostMessage } from "@/lib/listing-text";
import { getListing, markPublished } from "@/lib/listings";

export const maxDuration = 60;

const bodySchema = z.object({
  pageId: z.string().min(1),
  message: z.string().min(1).max(60_000).optional(),
});

export async function POST(request: Request, ctx: RouteContext<"/api/listings/[id]/facebook">) {
  const { id } = await ctx.params;
  try {
    const session = await getFacebookSession();
    if (!session) return NextResponse.json({ error: "Connectez-vous à Facebook d'abord." }, { status: 401 });

    const listing = await getListing(id);
    if (!listing) return NextResponse.json({ error: "Annonce introuvable" }, { status: 404 });
    if (!listing.locationConfirmed) {
      return NextResponse.json({ error: "Validez l'annonce (emplacement confirmé) avant de publier." }, { status: 400 });
    }

    const { pageId, message } = bodySchema.parse(await request.json());
    const page = (await listPages(session)).find((p) => p.id === pageId);
    if (!page) return NextResponse.json({ error: "Page introuvable ou non gérée par ce compte." }, { status: 403 });

    const result = await publishToPage(page, message ?? facebookPostMessage(listing), listing.photos);
    await markPublished(listing.id, page.id, result.postId);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
