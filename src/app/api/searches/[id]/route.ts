import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { deleteSearch, searchInputSchema, updateSearch } from "@/lib/searches";

export async function PUT(request: Request, ctx: RouteContext<"/api/searches/[id]">) {
  const { id } = await ctx.params;
  try {
    const input = searchInputSchema.parse(await request.json());
    const search = await updateSearch(id, input);
    if (!search) return NextResponse.json({ error: "Recherche introuvable" }, { status: 404 });
    return NextResponse.json(search);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/searches/[id]">) {
  const { id } = await ctx.params;
  try {
    const search = await deleteSearch(id);
    if (!search) return NextResponse.json({ error: "Recherche introuvable" }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
