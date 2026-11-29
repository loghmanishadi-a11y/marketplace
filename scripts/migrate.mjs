// Applies pending Drizzle migrations from ./drizzle before `next build`.
// Skipped (build continues) when no database URL is configured, so the app
// still builds without a database. A configured but failing database aborts
// the build rather than deploying an app whose tables are missing.
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url =
  process.env.DATABASE_URL_UNPOOLED ??
  process.env.POSTGRES_URL_NON_POOLING ??
  process.env.DATABASE_URL ??
  process.env.POSTGRES_URL;

if (process.env.SKIP_DB_MIGRATIONS === "1") {
  console.log("[migrate] SKIP_DB_MIGRATIONS=1 : migrations ignorées.");
  process.exit(0);
}

if (!url) {
  console.log("[migrate] Aucune URL de base de données définie : migrations ignorées.");
  process.exit(0);
}

const client = postgres(url, { max: 1, prepare: false, onnotice: () => {} });

try {
  await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
  console.log("[migrate] Migrations appliquées.");
} catch (error) {
  console.error("[migrate] Échec des migrations :", error);
  process.exitCode = 1;
} finally {
  await client.end({ timeout: 5 });
}
