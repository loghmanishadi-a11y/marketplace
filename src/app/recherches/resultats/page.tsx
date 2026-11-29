import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { describeSearch, marketplaceSearchUrl, searchLinks } from "@/lib/marketplace-search";
import { getCities, getSearchesByIds } from "@/lib/searches";
import { OpenAllButton } from "./open-all-button";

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

      <div className="card border-blue-200 bg-blue-50 text-sm text-blue-900">
        <p>
          Facebook ne propose aucune API publique de recherche Marketplace : l&apos;application ne récupère donc aucun
          résultat. Chaque carte ouvre la recherche correspondante <strong>dans un nouvel onglet</strong>, directement
          sur Facebook, avec <strong>votre session Facebook</strong> (connectez-vous d&apos;abord dans ce navigateur).
        </p>
        <p className="mt-2">
          « Ouvrir toutes » ouvre un onglet par ville : si seul le premier s&apos;ouvre, autorisez les fenêtres
          pop-up pour ce site. Si Facebook ne reconnaît pas une ville, il affiche la recherche autour de votre
          position Marketplace.
        </p>
      </div>

      {dbError && (
        <div className="card border-red-200 bg-red-50 text-sm text-red-800">Base de données indisponible : {dbError}</div>
      )}

      {!dbError && rows.length === 0 && (
        <div className="card text-center text-zinc-600">
          <p>Aucune recherche sélectionnée.</p>
          <Link href="/recherches" className="btn-primary mt-4">
            Choisir des recherches
          </Link>
        </div>
      )}

      {rows.map((s) => {
        const links = searchLinks(s, cities);
        return (
          <section key={s.id} className="card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{s.keyword}</h2>
                <p className="text-sm text-zinc-500">{describeSearch(s, cities)}</p>
              </div>
              <OpenAllButton urls={links.map((l) => l.url)} />
            </div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {links.map((l) => (
                <li key={l.url}>
                  <a
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex h-full flex-col gap-1 rounded-lg border border-zinc-200 bg-white p-4 transition hover:border-[#1877F2] hover:shadow-sm"
                  >
                    <span className="font-medium">{l.label} ↗</span>
                    <span className="text-xs text-zinc-500">Marketplace · « {s.keyword} »</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="text-xs text-zinc-500">
              Ville non reconnue ?{" "}
              <a
                href={marketplaceSearchUrl(s, null)}
                target="_blank"
                rel="noopener noreferrer"
                className="underline hover:text-zinc-900"
              >
                Rechercher autour de ma position Marketplace ↗
              </a>
            </p>
          </section>
        );
      })}
    </div>
  );
}
