// Builds Facebook Marketplace search URLs. Nothing is fetched: the links are
// opened in the user's browser, where Facebook uses their own session.

export type MarketplaceCity = { name: string; slug: string };

// Facebook location slugs are lowercase, without accents, spaces or hyphens
// (facebook.com/marketplace/montreal). A numeric Marketplace location id
// (copied from a Marketplace URL) works in place of a slug.
export const DEFAULT_QUEBEC_CITIES: MarketplaceCity[] = [
  { name: "Montréal", slug: "montreal" },
  { name: "Québec", slug: "quebec" },
  { name: "Laval", slug: "laval" },
  { name: "Gatineau", slug: "gatineau" },
  { name: "Longueuil", slug: "longueuil" },
  { name: "Sherbrooke", slug: "sherbrooke" },
  { name: "Trois-Rivières", slug: "troisrivieres" },
  { name: "Saguenay", slug: "saguenay" },
  { name: "Lévis", slug: "levis" },
];

export const RADIUS_OPTIONS_KM = [5, 10, 20, 40, 60, 80, 100, 250, 500];

const SLUG_RE = /^[a-z0-9]+$/;

/** Parses `MARKETPLACE_CITIES` ("Montréal=montreal,Québec=quebec,..."), falling back to the default list. */
export function parseCities(raw: string | undefined): MarketplaceCity[] {
  if (!raw?.trim()) return DEFAULT_QUEBEC_CITIES;
  const cities = raw
    .split(",")
    .map((entry) => {
      const [name, slug] = entry.split("=").map((s) => s?.trim() ?? "");
      return { name, slug: slug.toLowerCase() };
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

export function marketplaceSearchUrl(criteria: SearchCriteria, locationSlug: string | null): string {
  const path = locationSlug ? `marketplace/${encodeURIComponent(locationSlug)}/search` : "marketplace/search";
  const params = new URLSearchParams({ query: criteria.keyword });
  if (criteria.minPrice != null) params.set("minPrice", String(criteria.minPrice));
  if (criteria.maxPrice != null) params.set("maxPrice", String(criteria.maxPrice));
  if (locationSlug && criteria.radiusKm != null) params.set("radius", String(criteria.radiusKm));
  return `https://www.facebook.com/${path}?${params}`;
}

/** One link per city: the search's own city when set, otherwise every configured city. */
export function searchLinks(criteria: SearchCriteria, cities: MarketplaceCity[]): SearchLink[] {
  if (criteria.city) {
    const name = cities.find((c) => c.slug === criteria.city)?.name ?? criteria.city;
    return [{ label: name, url: marketplaceSearchUrl(criteria, criteria.city) }];
  }
  return cities.map((c) => ({ label: c.name, url: marketplaceSearchUrl(criteria, c.slug) }));
}

export function describeSearch(criteria: SearchCriteria, cities: MarketplaceCity[]): string {
  const parts: string[] = [];
  if (criteria.minPrice != null && criteria.maxPrice != null) parts.push(`${criteria.minPrice} $ à ${criteria.maxPrice} $`);
  else if (criteria.minPrice != null) parts.push(`dès ${criteria.minPrice} $`);
  else if (criteria.maxPrice != null) parts.push(`jusqu'à ${criteria.maxPrice} $`);
  parts.push(
    criteria.city ? (cities.find((c) => c.slug === criteria.city)?.name ?? criteria.city) : "Toutes les villes (Québec)",
  );
  if (criteria.radiusKm != null) parts.push(`rayon ${criteria.radiusKm} km`);
  return parts.join(" · ");
}
