export const CATEGORIES = [
  { id: "furniture", fr: "Mobilier", en: "Furniture" },
  { id: "appliances", fr: "Électroménagers", en: "Appliances" },
  { id: "electronics", fr: "Électronique et ordinateurs", en: "Electronics & computers" },
  { id: "phones", fr: "Téléphones mobiles", en: "Mobile phones" },
  { id: "home_goods", fr: "Articles ménagers", en: "Household" },
  { id: "garden", fr: "Jardin et extérieur", en: "Garden & outdoor" },
  { id: "tools", fr: "Outils", en: "Tools" },
  { id: "home_improvement", fr: "Rénovation", en: "Home improvement supplies" },
  { id: "clothing", fr: "Vêtements et chaussures", en: "Clothing & shoes" },
  { id: "jewelry", fr: "Bijoux et accessoires", en: "Jewelry & accessories" },
  { id: "bags", fr: "Sacs et bagages", en: "Bags & luggage" },
  { id: "health_beauty", fr: "Santé et beauté", en: "Health & beauty" },
  { id: "baby_kids", fr: "Bébés et enfants", en: "Baby & kids" },
  { id: "toys_games", fr: "Jouets et jeux", en: "Toys & games" },
  { id: "video_games", fr: "Jeux vidéo", en: "Video games" },
  { id: "books_movies_music", fr: "Livres, films et musique", en: "Books, movies & music" },
  { id: "musical_instruments", fr: "Instruments de musique", en: "Musical instruments" },
  { id: "sports_outdoors", fr: "Sports et plein air", en: "Sporting goods" },
  { id: "bicycles", fr: "Vélos", en: "Bicycles" },
  { id: "auto_parts", fr: "Pièces auto", en: "Auto parts" },
  { id: "pet_supplies", fr: "Articles pour animaux", en: "Pet supplies" },
  { id: "arts_crafts", fr: "Arts et artisanat", en: "Arts & crafts" },
  { id: "antiques_collectibles", fr: "Antiquités et objets de collection", en: "Antiques & collectibles" },
  { id: "office", fr: "Fournitures de bureau", en: "Office supplies" },
  { id: "misc", fr: "Divers", en: "Miscellaneous" },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

// Same four values Marketplace offers for "Condition".
export const CONDITIONS = [
  { id: "new", fr: "Neuf", en: "New" },
  { id: "used_like_new", fr: "Usagé – comme neuf", en: "Used – like new" },
  { id: "used_good", fr: "Usagé – bon état", en: "Used – good" },
  { id: "used_fair", fr: "Usagé – état correct", en: "Used – fair" },
] as const;

export type ConditionId = (typeof CONDITIONS)[number]["id"];

export function categoryLabel(id: string | null | undefined, lang: "fr" | "en" = "fr") {
  return CATEGORIES.find((c) => c.id === id)?.[lang] ?? "";
}

export function conditionLabel(id: string | null | undefined, lang: "fr" | "en" = "fr") {
  return CONDITIONS.find((c) => c.id === id)?.[lang] ?? "";
}

export function formatPrice(price: number | null | undefined, currency: string, lang: "fr" | "en" = "fr") {
  if (price == null) return "";
  return new Intl.NumberFormat(lang === "fr" ? "fr-CA" : "en-CA", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(price);
}
