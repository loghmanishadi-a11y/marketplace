import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createSearch, listSearches, searchInputSchema } from "@/lib/searches";

export async function GET() {
  try {
    return NextResponse.json(await listSearches());
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const input = searchInputSchema.parse(await request.json());
    return NextResponse.json(await createSearch(input), { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
