// "blob": read-write token (client token upload); "blob-presigned": store id + Vercel OIDC;
// "local": dev fallback in .uploads/; "unavailable": deployed on Vercel without any Blob credentials.
export type UploadMode = "blob" | "blob-presigned" | "local" | "unavailable";

export const BLOB_MISSING_TEXT =
  "Vercel Blob n'est pas configuré pour ce déploiement : aucune variable BLOB_READ_WRITE_TOKEN (ou <PRÉFIXE>_READ_WRITE_TOKEN) n'est visible. Connectez le Blob store à l'environnement Production puis redéployez.";

export const BLOB_MISSING_MESSAGE = `${BLOB_MISSING_TEXT} Diagnostic : /api/health`;
