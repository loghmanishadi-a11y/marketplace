import {
  handleUpload,
  handleUploadPresigned,
  type HandleUploadBody,
  type HandleUploadPresignedBody,
} from "@vercel/blob/client";
import { issueSignedToken } from "@vercel/blob";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { blobConfig } from "@/lib/storage";
import { BLOB_MISSING_MESSAGE } from "@/lib/upload-mode";

const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_SIZE = 20 * 1024 * 1024;

// Issues short-lived upload credentials so the browser uploads straight to Vercel Blob,
// bypassing the 4.5 MB request body limit of Vercel Functions.
export async function POST(request: Request) {
  const config = blobConfig();
  if (!config) return NextResponse.json({ error: BLOB_MISSING_MESSAGE }, { status: 503 });

  try {
    if (config.kind === "token") {
      const body = (await request.json()) as HandleUploadBody;
      const result = await handleUpload({
        body,
        request,
        token: config.token,
        onBeforeGenerateToken: async () => ({
          allowedContentTypes: ALLOWED_IMAGE_TYPES,
          maximumSizeInBytes: MAX_SIZE,
          addRandomSuffix: true,
        }),
      });
      return NextResponse.json(result);
    }

    const body = (await request.json()) as HandleUploadPresignedBody;
    const result = await handleUploadPresigned({
      body,
      request,
      getSignedToken: async (pathname) => ({
        token: await issueSignedToken({
          storeId: config.storeId,
          pathname,
          operations: ["put"],
          allowedContentTypes: ALLOWED_IMAGE_TYPES,
          maximumSizeInBytes: MAX_SIZE,
        }),
        urlOptions: { allowedContentTypes: ALLOWED_IMAGE_TYPES, maximumSizeInBytes: MAX_SIZE, addRandomSuffix: true },
      }),
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error, 400);
  }
}
