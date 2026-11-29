import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { savedSearches, type SavedSearch } from "@/db/schema";
import { parseCities } from "./marketplace-search";

export function getCities() {
  return parseCities(process.env.MARKETPLACE_CITIES);
}

const optionalPrice = z.number().int().min(0).max(10_000_000).nullable();

export const searchInputSchema = z
  .object({
    keyword: z.string().trim().min(1, "Mot-clé requis").max(120),
    minPrice: optionalPrice,
    maxPrice: optionalPrice,
    city: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .refine((v) => v == null || getCities().some((c) => c.slug === v), "Ville inconnue"),
    radiusKm: z.number().int().min(1).max(500).nullable(),
  })
  .refine((s) => s.minPrice == null || s.maxPrice == null || s.minPrice <= s.maxPrice, {
    message: "Le prix minimum dépasse le prix maximum",
    path: ["maxPrice"],
  });

export type SearchInput = z.output<typeof searchInputSchema>;

export async function listSearches() {
  return getDb().select().from(savedSearches).orderBy(desc(savedSearches.createdAt));
}

export async function getSearchesByIds(ids: string[]): Promise<SavedSearch[]> {
  const valid = ids.filter((id) => z.uuid().safeParse(id).success);
  if (!valid.length) return [];
  return getDb()
    .select()
    .from(savedSearches)
    .where(inArray(savedSearches.id, valid))
    .orderBy(desc(savedSearches.createdAt));
}

export async function createSearch(input: SearchInput) {
  const [row] = await getDb().insert(savedSearches).values(input).returning();
  return row;
}

export async function updateSearch(id: string, input: SearchInput) {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await getDb().update(savedSearches).set(input).where(eq(savedSearches.id, id)).returning();
  return row ?? null;
}

export async function deleteSearch(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await getDb().delete(savedSearches).where(eq(savedSearches.id, id)).returning();
  return row ?? null;
}
