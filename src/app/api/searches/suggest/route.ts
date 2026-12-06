import { NextResponse } from "next/server";
import { z } from "zod";
import { suggestMarketplaceSearches } from "@/lib/ai";
import { jsonError } from "@/lib/http";

const bodySchema = z.object({
  specs: z.string().trim().min(1, "Décrivez l'article recherché").max(2000),
});

export async function POST(request: Request) {
  try {
    const { specs } = bodySchema.parse(await request.json());
    const result = await suggestMarketplaceSearches(specs);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
