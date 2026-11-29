import { categoryLabel, conditionLabel, formatPrice } from "./catalog";

export type ListingTextSource = {
  titleFr: string;
  titleEn: string;
  descriptionFr: string;
  descriptionEn: string;
  condition: string | null;
  category: string | null;
  price: number | null;
  currency: string;
  city: string | null;
  postalCode: string | null;
};

function lines(...parts: (string | null | undefined | false)[]) {
  return parts.filter((p): p is string => Boolean(p && p.trim())).join("\n");
}

function location(l: ListingTextSource) {
  return [l.city, l.postalCode].filter(Boolean).join(" ");
}

export function frenchBlock(l: ListingTextSource) {
  return lines(
    l.descriptionFr,
    l.condition && `État : ${conditionLabel(l.condition, "fr")}`,
    location(l) && `Lieu : ${location(l)}`,
  );
}

export function englishBlock(l: ListingTextSource) {
  return lines(
    l.descriptionEn,
    l.condition && `Condition: ${conditionLabel(l.condition, "en")}`,
    location(l) && `Location: ${location(l)}`,
  );
}

export function bilingualDescription(l: ListingTextSource) {
  return `${frenchBlock(l)}\n\n— English —\n${englishBlock(l)}`;
}

export function bilingualTitle(l: ListingTextSource) {
  if (!l.titleEn || l.titleEn === l.titleFr) return l.titleFr;
  return `${l.titleFr} / ${l.titleEn}`;
}

export function facebookPostMessage(l: ListingTextSource) {
  const price = formatPrice(l.price, l.currency, "fr");
  return lines(
    `${bilingualTitle(l)}${price ? ` — ${price}` : ""}`,
    l.category && `${categoryLabel(l.category, "fr")} / ${categoryLabel(l.category, "en")}`,
    "",
  ) + `\n\n${bilingualDescription(l)}`;
}
