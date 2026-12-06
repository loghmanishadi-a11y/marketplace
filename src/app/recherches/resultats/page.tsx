import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { getCities, getSearchesByIds } from "@/lib/searches";
import { GeoResults } from "./geo-results";

export const metadata: Metadata = { title: "Résultats de recherche · Annonces Marketplace" };

export default async function SearchResultsPage({ searchParams }: PageProps<"/recherches/resultats">) {
  await connection();
  const { ids } = await searchParams;
  const idList = (Array.isArray(ids) ? ids.join(",") : (ids ?? "")).split(",").filter(Boolean);

  const cities = getCities();
  let rows: Awaited<ReturnType<typeof getSearchesByIds>> = [];
  let dbError: string | null = null;
  try {
    rows = await getSearchesByIds(idList);
  } catch (error) {
    dbError = error instanceof Error ? error.message : String(error);
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/recherches" className="text-sm text-zinc-600 hover:underline">
          ← Mes recherches
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Résultats sur Facebook Marketplace</h1>
      </div>

      {dbError && (
        <div className="card border-red-200 bg-red-50 text-sm text-red-800">Base de données indisponible : {dbError}</div>
      )}

      {!dbError && (
        <GeoResults
          searches={rows.map((s) => ({ ...s, createdAt: s.createdAt.toISOString() }))}
          cities={cities}
        />
      )}
    </div>
  );
}
