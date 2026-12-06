import type { Metadata } from "next";
import { connection } from "next/server";
import { getCities, listSearches } from "@/lib/searches";
import { SearchManager } from "./search-manager";

export const metadata: Metadata = { title: "Rechercher un article · Annonces Marketplace" };

export default async function SearchesPage() {
  await connection();

  let rows: Awaited<ReturnType<typeof listSearches>> = [];
  let dbError: string | null = null;
  try {
    rows = await listSearches();
  } catch (error) {
    dbError = error instanceof Error ? error.message : String(error);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Rechercher un article</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Décrivez ce que vous cherchez : l&apos;IA propose des mots-clés Marketplace, puis les recherches s&apos;ouvrent
          autour de <strong>votre position</strong> (rayon 40&nbsp;km par défaut).
        </p>
      </div>

      {dbError ? (
        <div className="card border-red-200 bg-red-50 text-sm text-red-800">
          Base de données indisponible : {dbError}
          <br />
          Vérifiez <code>DATABASE_URL</code> et lancez <code>npm run db:migrate</code>.
        </div>
      ) : (
        <SearchManager
          initialSearches={rows.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() }))}
          cities={getCities()}
        />
      )}
    </div>
  );
}
