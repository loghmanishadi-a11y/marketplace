import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { deleteListing, getListing, updateListing, updateListingSchema } from "@/lib/listings";
import { deletePhotos } from "@/lib/storage";

export async function GET(_request: Request, ctx: RouteContext<"/api/listings/[id]">) {
  const { id } = await ctx.params;
  try {
    const listing = await getListing(id);
    if (!listing) return NextResponse.json({ error: "Annonce introuvable" }, { status: 404 });
    return NextResponse.json(listing);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: Request, ctx: RouteContext<"/api/listings/[id]">) {
  const { id } = await ctx.params;
  try {
    const existing = await getListing(id);
    if (!existing) return NextResponse.json({ error: "Annonce introuvable" }, { status: 404 });
    const input = updateListingSchema.parse(await request.json());
    const removed = existing.photos.filter((p) => !input.photos.some((q) => q.url === p.url));
    const listing = await updateListing(id, input);
    if (removed.length) await deletePhotos(removed);
    return NextResponse.json(listing);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/listings/[id]">) {
  const { id } = await ctx.params;
  try {
    const listing = await deleteListing(id);
    if (!listing) return NextResponse.json({ error: "Annonce introuvable" }, { status: 404 });
    await deletePhotos(listing.photos);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
