import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { savedSearches, type SavedSearch } from "@/db/schema";
import { DEFAULT_RADIUS_KM, parseCities } from "./marketplace-search";

export function getCities() {
  return parseCities(process.env.MARKETPLACE_CITIES);
}

const optionalPrice = z.number().int().min(0).max(10_000_000).nullable();

export const searchInputSchema = z
  .object({
    keyword: z.string().trim().min(1, "Mot-clé requis").max(120),
    minPrice: optionalPrice,
    maxPrice: optionalPrice,
    // null = autour de la position GPS de l'utilisateur (résolue à l'ouverture des résultats).
    city: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .refine((v) => v == null || getCities().some((c) => c.slug === v), "Ville inconnue"),
    radiusKm: z
      .number()
      .int()
      .min(1)
      .max(500)
      .nullable()
      .transform((v) => v ?? DEFAULT_RADIUS_KM),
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
  const [row] = await getDb()
    .insert(savedSearches)
    .values({
      ...input,
      city: input.city,
      radiusKm: input.radiusKm ?? DEFAULT_RADIUS_KM,
    })
    .returning();
  return row;
}

export async function updateSearch(id: string, input: SearchInput) {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await getDb()
    .update(savedSearches)
    .set({
      ...input,
      radiusKm: input.radiusKm ?? DEFAULT_RADIUS_KM,
    })
    .where(eq(savedSearches.id, id))
    .returning();
  return row ?? null;
}

export async function deleteSearch(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await getDb().delete(savedSearches).where(eq(savedSearches.id, id)).returning();
  return row ?? null;
}
