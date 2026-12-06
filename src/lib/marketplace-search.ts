// Builds Facebook Marketplace search URLs. Nothing is fetched: the links are
// opened in the user's browser, where Facebook uses their own session.

export type MarketplaceCity = { name: string; slug: string; lat: number; lon: number };

// Facebook location slugs are lowercase, without accents, spaces or hyphens
// (facebook.com/marketplace/montreal). A numeric Marketplace location id
// (copied from a Marketplace URL) works in place of a slug.
export const DEFAULT_QUEBEC_CITIES: MarketplaceCity[] = [
  { name: "Montréal", slug: "montreal", lat: 45.5017, lon: -73.5673 },
  { name: "Québec", slug: "quebec", lat: 46.8139, lon: -71.208 },
  { name: "Laval", slug: "laval", lat: 45.6066, lon: -73.7124 },
  { name: "Gatineau", slug: "gatineau", lat: 45.4765, lon: -75.7013 },
  { name: "Longueuil", slug: "longueuil", lat: 45.5312, lon: -73.5185 },
  { name: "Sherbrooke", slug: "sherbrooke", lat: 45.4042, lon: -71.8929 },
  { name: "Trois-Rivières", slug: "troisrivieres", lat: 46.343, lon: -72.5432 },
  { name: "Saguenay", slug: "saguenay", lat: 48.428, lon: -71.0685 },
  { name: "Lévis", slug: "levis", lat: 46.7382, lon: -71.2465 },
];

/** Rayon par défaut des recherches « autour de moi ». */
export const DEFAULT_RADIUS_KM = 40;

export const RADIUS_OPTIONS_KM = [5, 10, 20, 40, 60, 80, 100, 250, 500];

const SLUG_RE = /^[a-z0-9]+$/;

/** Parses `MARKETPLACE_CITIES` ("Montréal=montreal,Québec=quebec,..."), falling back to the default list. */
export function parseCities(raw: string | undefined): MarketplaceCity[] {
  if (!raw?.trim()) return DEFAULT_QUEBEC_CITIES;
  const cities = raw
    .split(",")
    .map((entry) => {
      const [name, slug] = entry.split("=").map((s) => s?.trim() ?? "");
      const known = DEFAULT_QUEBEC_CITIES.find((c) => c.slug === slug.toLowerCase());
      return {
        name,
        slug: slug.toLowerCase(),
        lat: known?.lat ?? 0,
        lon: known?.lon ?? 0,
      };
    })
    .filter((c) => c.name && SLUG_RE.test(c.slug));
  return cities.length ? cities : DEFAULT_QUEBEC_CITIES;
}

export type SearchCriteria = {
  keyword: string;
  minPrice: number | null;
  maxPrice: number | null;
  city: string | null;
  radiusKm: number | null;
};

export type SearchLink = { label: string; url: string };

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

/** Ville configurée la plus proche des coordonnées GPS (pour l’URL Marketplace). */
export function nearestCity(
  lat: number,
  lon: number,
  cities: MarketplaceCity[] = DEFAULT_QUEBEC_CITIES,
): MarketplaceCity & { distanceKm: number } {
  const withCoords = cities.filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lon) && (c.lat !== 0 || c.lon !== 0));
  const pool = withCoords.length ? withCoords : DEFAULT_QUEBEC_CITIES;
  let best = pool[0]!;
  let bestDist = haversineKm(lat, lon, best.lat, best.lon);
  for (const city of pool.slice(1)) {
    const d = haversineKm(lat, lon, city.lat, city.lon);
    if (d < bestDist) {
      best = city;
      bestDist = d;
    }
  }
  return { ...best, distanceKm: Math.round(bestDist) };
}

export function marketplaceSearchUrl(criteria: SearchCriteria, locationSlug: string | null): string {
  const path = locationSlug ? `marketplace/${encodeURIComponent(locationSlug)}/search` : "marketplace/search";
  const params = new URLSearchParams({ query: criteria.keyword });
  if (criteria.minPrice != null) params.set("minPrice", String(criteria.minPrice));
  if (criteria.maxPrice != null) params.set("maxPrice", String(criteria.maxPrice));
  const radius = criteria.radiusKm ?? DEFAULT_RADIUS_KM;
  params.set("radius", String(radius));
  return `https://www.facebook.com/${path}?${params}`;
}

/**
 * Liens Marketplace.
 * - Si `resolvedSlug` est fourni (géoloc), un seul lien autour de cette ville.
 * - Sinon si `criteria.city` est défini, un lien pour cette ville.
 * - Sinon un lien générique (Facebook utilisera la position du compte / IP).
 */
export function searchLinks(
  criteria: SearchCriteria,
  cities: MarketplaceCity[],
  resolvedSlug?: string | null,
): SearchLink[] {
  const slug = resolvedSlug !== undefined ? resolvedSlug : criteria.city;
  if (slug) {
    const name = cities.find((c) => c.slug === slug)?.name ?? slug;
    return [{ label: name, url: marketplaceSearchUrl(criteria, slug) }];
  }
  return [{ label: "Autour de moi", url: marketplaceSearchUrl(criteria, null) }];
}

export function describeSearch(
  criteria: SearchCriteria,
  cities: MarketplaceCity[],
  resolved?: { name: string; distanceKm?: number } | null,
): string {
  const parts: string[] = [];
  if (criteria.minPrice != null && criteria.maxPrice != null) parts.push(`${criteria.minPrice} $ à ${criteria.maxPrice} $`);
  else if (criteria.minPrice != null) parts.push(`dès ${criteria.minPrice} $`);
  else if (criteria.maxPrice != null) parts.push(`jusqu'à ${criteria.maxPrice} $`);

  if (resolved) {
    parts.push(
      resolved.distanceKm != null
        ? `Autour de moi → ${resolved.name} (~${resolved.distanceKm} km)`
        : `Autour de moi → ${resolved.name}`,
    );
  } else if (criteria.city) {
    parts.push(cities.find((c) => c.slug === criteria.city)?.name ?? criteria.city);
  } else {
    parts.push("Autour de moi (géolocalisation)");
  }

  const radius = criteria.radiusKm ?? DEFAULT_RADIUS_KM;
  parts.push(`rayon ${radius} km`);
  return parts.join(" · ");
}
