import "server-only";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { listings, type Listing } from "@/db/schema";
import { analyzePhotos } from "./ai";
import { CATEGORIES, CONDITIONS } from "./catalog";

export const photoSchema = z.object({
  url: z.string().refine((u) => u.startsWith("https://") || u.startsWith("/api/uploads/"), "URL de photo invalide"),
  pathname: z.string(),
  contentType: z.string().optional(),
});

const nullableText = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable();

export const updateListingSchema = z.object({
  titleFr: z.string().trim().min(1, "Titre FR requis").max(120),
  titleEn: z.string().trim().min(1, "Titre EN requis").max(120),
  descriptionFr: z.string().trim().min(1, "Description FR requise").max(5000),
  descriptionEn: z.string().trim().min(1, "Description EN requise").max(5000),
  category: z.enum(CATEGORIES.map((c) => c.id) as [string, ...string[]]),
  condition: z.enum(CONDITIONS.map((c) => c.id) as [string, ...string[]]),
  brand: nullableText,
  dimensions: nullableText,
  attributes: z.array(z.object({ labelFr: z.string(), labelEn: z.string(), value: z.string() })).max(20),
  price: z.number().int().min(0).max(10_000_000).nullable(),
  currency: z.string().length(3),
  address: nullableText,
  city: z.string().trim().min(1, "Ville requise"),
  postalCode: nullableText,
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  locationConfirmed: z.literal(true, { error: "Confirmez l'emplacement" }),
  photos: z.array(photoSchema).min(1).max(20),
});

export type UpdateListingInput = z.input<typeof updateListingSchema>;

export function defaultCurrency() {
  return process.env.DEFAULT_CURRENCY ?? "CAD";
}

export async function listListings() {
  return getDb().select().from(listings).orderBy(desc(listings.updatedAt));
}

export async function getListing(id: string): Promise<Listing | null> {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await getDb().select().from(listings).where(eq(listings.id, id)).limit(1);
  return row ?? null;
}

export async function createListing(photos: z.infer<typeof photoSchema>[]) {
  const [row] = await getDb()
    .insert(listings)
    .values({ photos, currency: defaultCurrency() })
    .returning();
  return row;
}

export async function runAnalysis(listing: Listing, hint?: string) {
  const { analysis, model } = await analyzePhotos(listing.photos, { currency: listing.currency, hint });
  const [row] = await getDb()
    .update(listings)
    .set({
      titleFr: analysis.title_fr,
      titleEn: analysis.title_en,
      descriptionFr: analysis.description_fr,
      descriptionEn: analysis.description_en,
      category: analysis.category,
      condition: analysis.condition,
      brand: analysis.brand,
      dimensions: analysis.dimensions,
      attributes: analysis.attributes.map((a) => ({ labelFr: a.label_fr, labelEn: a.label_en, value: a.value })),
      suggestedPrice: analysis.suggested_price == null ? null : Math.round(analysis.suggested_price),
      price: listing.price ?? (analysis.suggested_price == null ? null : Math.round(analysis.suggested_price)),
      aiModel: model,
      aiRaw: analysis,
      analyzedAt: new Date(),
    })
    .where(eq(listings.id, listing.id))
    .returning();
  return row;
}

export async function updateListing(id: string, input: z.output<typeof updateListingSchema>) {
  const { locationConfirmed, ...rest } = input;
  const [row] = await getDb()
    .update(listings)
    .set({ ...rest, locationConfirmed: locationConfirmed ? new Date() : null, status: "ready" })
    .where(eq(listings.id, id))
    .returning();
  return row ?? null;
}

export async function markPublished(id: string, pageId: string, postId: string) {
  await getDb()
    .update(listings)
    .set({ status: "published", facebookPageId: pageId, facebookPostId: postId, publishedAt: new Date() })
    .where(eq(listings.id, id));
}

export async function deleteListing(id: string) {
  const [row] = await getDb().delete(listings).where(eq(listings.id, id)).returning();
  return row ?? null;
}
