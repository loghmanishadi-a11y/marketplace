"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { SavedSearch } from "@/db/schema";
import {
  DEFAULT_RADIUS_KM,
  describeSearch,
  nearestCity,
  searchLinks,
  type MarketplaceCity,
} from "@/lib/marketplace-search";
import { OpenAllButton } from "./open-all-button";

type SerializedSearch = Omit<SavedSearch, "createdAt"> & { createdAt: string };

type GeoState =
  | { status: "pending" }
  | { status: "ok"; city: MarketplaceCity & { distanceKm: number } }
  | { status: "denied"; message: string };

export function GeoResults({
  searches,
  cities,
}: {
  searches: SerializedSearch[];
  cities: MarketplaceCity[];
}) {
  const [geo, setGeo] = useState<GeoState>({ status: "pending" });

  useEffect(() => {
    if (!navigator.geolocation) {
      setGeo({
        status: "denied",
        message: "La géolocalisation n'est pas disponible dans ce navigateur.",
      });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo({
          status: "ok",
          city: nearestCity(pos.coords.latitude, pos.coords.longitude, cities),
        });
      },
      (err) => {
        setGeo({
          status: "denied",
          message:
            err.code === err.PERMISSION_DENIED
              ? "Autorisation de localisation refusée. Les liens utiliseront la position Marketplace de votre compte Facebook."
              : "Impossible d'obtenir votre position. Les liens utiliseront la position Marketplace de votre compte Facebook.",
        });
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 60_000 },
    );
  }, [cities]);

  const resolvedSlug = geo.status === "ok" ? geo.city.slug : null;
  const resolvedLabel =
    geo.status === "ok"
      ? { name: geo.city.name, distanceKm: geo.city.distanceKm }
      : null;

  const allUrls = useMemo(() => {
    if (geo.status === "pending") return [];
    return searches.flatMap((s) => searchLinks(s, cities, resolvedSlug).map((l) => l.url));
  }, [searches, cities, geo.status, resolvedSlug]);

  if (searches.length === 0) {
    return (
      <div className="card text-center text-zinc-600">
        <p>Aucune recherche sélectionnée.</p>
        <Link href="/recherches" className="btn-primary mt-4">
          Choisir des recherches
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="card border-blue-200 bg-blue-50 text-sm text-blue-900">
        <p>
          Facebook ne propose aucune API publique de recherche Marketplace : l&apos;application ne récupère donc aucun
          résultat. Chaque lien s&apos;ouvre <strong>dans un nouvel onglet</strong> avec{" "}
          <strong>votre session Facebook</strong>.
        </p>
        <p className="mt-2">
          Zone de recherche : <strong>autour de vous, rayon {DEFAULT_RADIUS_KM} km</strong> (ville Marketplace la plus
          proche de votre GPS). Si la géolocalisation est refusée, Facebook utilisera la position enregistrée dans votre
          compte Marketplace.
        </p>
        {geo.status === "pending" && (
          <p className="mt-2 font-medium">Demande de votre position en cours…</p>
        )}
        {geo.status === "ok" && (
          <p className="mt-2 font-medium">
            Position : près de {geo.city.name} (~{geo.city.distanceKm} km) · rayon {DEFAULT_RADIUS_KM} km
          </p>
        )}
        {geo.status === "denied" && <p className="mt-2 font-medium text-amber-900">{geo.message}</p>}
      </div>

      {geo.status !== "pending" && allUrls.length > 1 && (
        <div className="flex justify-end">
          <OpenAllButton urls={allUrls} />
        </div>
      )}

      {searches.map((s) => {
        const criteria = {
          ...s,
          radiusKm: s.radiusKm ?? DEFAULT_RADIUS_KM,
        };
        const links =
          geo.status === "pending" ? [] : searchLinks(criteria, cities, resolvedSlug);
        return (
          <section key={s.id} className="card space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold">{s.keyword}</h2>
                <p className="text-sm text-zinc-500">
                  {describeSearch(criteria, cities, resolvedLabel)}
                </p>
              </div>
              {links.length > 0 && <OpenAllButton urls={links.map((l) => l.url)} />}
            </div>
            {geo.status === "pending" ? (
              <p className="text-sm text-zinc-500">En attente de la géolocalisation…</p>
            ) : (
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
                      <span className="text-xs text-zinc-500">
                        Marketplace · « {s.keyword} » · {criteria.radiusKm} km
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
