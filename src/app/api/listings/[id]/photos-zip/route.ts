import JSZip from "jszip";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getListing } from "@/lib/listings";
import { extensionFor, readPhoto } from "@/lib/storage";

export async function GET(_request: Request, ctx: RouteContext<"/api/listings/[id]/photos-zip">) {
  const { id } = await ctx.params;
  try {
    const listing = await getListing(id);
    if (!listing) return NextResponse.json({ error: "Annonce introuvable" }, { status: 404 });

    const zip = new JSZip();
    const files = await Promise.all(listing.photos.map(readPhoto));
    files.forEach(({ bytes, contentType }, i) => {
      zip.file(`photo-${String(i + 1).padStart(2, "0")}.${extensionFor(contentType)}`, bytes);
    });
    const data = await zip.generateAsync({ type: "uint8array", compression: "STORE" });

    const slug = (listing.titleFr || "annonce")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase()
      .slice(0, 60);

    return new Response(new Blob([data as Uint8Array<ArrayBuffer>]), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${slug || "annonce"}-photos.zip"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
