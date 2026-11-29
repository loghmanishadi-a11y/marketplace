import { sql } from "drizzle-orm";
import { connection, NextResponse } from "next/server";
import { getDb } from "@/db";
import { aiConfig } from "@/lib/ai";
import { facebookConfigured } from "@/lib/facebook";
import { blobConfig, blobRelatedEnvNames, uploadMode } from "@/lib/storage";

// Reports which services this deployment sees at runtime. Never returns secret values.
function present(name: string) {
  return Boolean(process.env[name]?.trim());
}

function firstPresent(...names: string[]) {
  return names.find(present) ?? null;
}

async function checkDatabase() {
  const source = firstPresent("DATABASE_URL", "POSTGRES_URL");
  if (!source) return { configured: false, source, ok: false, error: "DATABASE_URL absent" };
  try {
    const rows = await getDb().execute<{ listings: string | null }>(
      sql`select to_regclass('public.listings')::text as listings`,
    );
    const tableExists = Boolean(rows[0]?.listings);
    return {
      configured: true,
      source,
      ok: tableExists,
      listingsTable: tableExists,
      ...(tableExists ? {} : { error: "Table listings absente : redéployez pour appliquer les migrations." }),
    };
  } catch (error) {
    return { configured: true, source, ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

export async function GET() {
  await connection();
  const blob = blobConfig();
  const ai = aiConfig();
  const sessionSecret = process.env.SESSION_SECRET ?? "";
  const database = await checkDatabase();

  const report = {
    ok: database.ok && blob !== null,
    deployment: {
      vercel: present("VERCEL"),
      environment: process.env.VERCEL_ENV ?? (process.env.NODE_ENV || null),
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
      node: process.version,
    },
    database,
    blob: {
      configured: blob !== null,
      mode: uploadMode(),
      auth: blob?.kind ?? null,
      source: blob?.source ?? null,
      relatedEnvNames: blobRelatedEnvNames(),
    },
    ai: {
      configured: ai !== null,
      provider: ai?.provider ?? null,
      model: ai?.model ?? null,
      keySource: ai?.keySource ?? null,
      openaiKey: present("OPENAI_API_KEY"),
      geminiKey: present("GEMINI_API_KEY") || present("GOOGLE_API_KEY"),
    },
    facebook: {
      configured: facebookConfigured(),
      appId: present("FACEBOOK_APP_ID"),
      appSecret: present("FACEBOOK_APP_SECRET"),
      appUrl: process.env.APP_URL ?? null,
    },
    security: {
      sessionSecret: sessionSecret.length >= 32 ? "ok" : sessionSecret ? "trop court (32 caractères min.)" : "absent",
      appPassword: present("APP_PASSWORD"),
    },
  };

  return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
}
