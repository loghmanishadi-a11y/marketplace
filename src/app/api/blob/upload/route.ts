import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Issues short-lived client tokens so the browser uploads straight to Vercel Blob,
// bypassing the 4.5 MB request body limit of Vercel Functions.
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as HandleUploadBody;
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => ({
        allowedContentTypes: ALLOWED_IMAGE_TYPES,
        maximumSizeInBytes: 20 * 1024 * 1024,
        addRandomSuffix: true,
      }),
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error, 400);
  }
}
