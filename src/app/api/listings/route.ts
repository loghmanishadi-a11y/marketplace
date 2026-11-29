import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/http";
import { createListing, listListings, photoSchema, runAnalysis } from "@/lib/listings";

export async function GET() {
  try {
    return NextResponse.json(await listListings());
  } catch (error) {
    return jsonError(error);
  }
}

const createSchema = z.object({
  photos: z.array(photoSchema).min(1, "Ajoutez au moins une photo").max(20),
  hint: z.string().max(500).optional(),
  analyze: z.boolean().default(true),
});

export async function POST(request: Request) {
  try {
    const input = createSchema.parse(await request.json());
    let listing = await createListing(input.photos);
    let analysisError: string | null = null;
    if (input.analyze) {
      try {
        listing = await runAnalysis(listing, input.hint);
      } catch (error) {
        analysisError = error instanceof Error ? error.message : String(error);
      }
    }
    return NextResponse.json({ listing, analysisError }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
