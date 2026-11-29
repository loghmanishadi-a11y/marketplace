import { doublePrecision, integer, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export type Photo = {
  url: string;
  pathname: string;
  contentType?: string;
};

export type Attribute = {
  labelFr: string;
  labelEn: string;
  value: string;
};

export const listings = pgTable("listings", {
  id: uuid("id").primaryKey().defaultRandom(),
  status: text("status", { enum: ["draft", "ready", "published"] }).notNull().default("draft"),

  photos: jsonb("photos").$type<Photo[]>().notNull().default([]),

  titleFr: text("title_fr").notNull().default(""),
  titleEn: text("title_en").notNull().default(""),
  descriptionFr: text("description_fr").notNull().default(""),
  descriptionEn: text("description_en").notNull().default(""),
  category: text("category"),
  condition: text("condition"),
  brand: text("brand"),
  dimensions: text("dimensions"),
  attributes: jsonb("attributes").$type<Attribute[]>().notNull().default([]),

  price: integer("price"),
  suggestedPrice: integer("suggested_price"),
  currency: text("currency").notNull().default("CAD"),

  address: text("address"),
  city: text("city"),
  postalCode: text("postal_code"),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  locationConfirmed: timestamp("location_confirmed_at", { withTimezone: true }),

  aiModel: text("ai_model"),
  aiRaw: jsonb("ai_raw"),
  analyzedAt: timestamp("analyzed_at", { withTimezone: true }),

  facebookPageId: text("facebook_page_id"),
  facebookPostId: text("facebook_post_id"),
  publishedAt: timestamp("published_at", { withTimezone: true }),

  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export type Listing = typeof listings.$inferSelect;
export type NewListing = typeof listings.$inferInsert;

// Saved Marketplace searches only; results are never fetched nor stored.
export const savedSearches = pgTable("saved_searches", {
  id: uuid("id").primaryKey().defaultRandom(),
  keyword: text("keyword").notNull(),
  minPrice: integer("min_price"),
  maxPrice: integer("max_price"),
  // Marketplace location slug (see lib/marketplace-search.ts); null = every configured city.
  city: text("city"),
  radiusKm: integer("radius_km"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type SavedSearch = typeof savedSearches.$inferSelect;
