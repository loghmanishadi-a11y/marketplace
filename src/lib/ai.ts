import "server-only";
import OpenAI from "openai";
import { z } from "zod";
import type { Photo } from "@/db/schema";
import { CATEGORIES, CONDITIONS } from "./catalog";
import { isLocalPhoto, readPhoto } from "./storage";

const MAX_IMAGES = 6;

export const analysisSchema = z.object({
  title_fr: z.string(),
  title_en: z.string(),
  description_fr: z.string(),
  description_en: z.string(),
  category: z.enum(CATEGORIES.map((c) => c.id) as [string, ...string[]]),
  condition: z.enum(CONDITIONS.map((c) => c.id) as [string, ...string[]]),
  brand: z.string().nullable(),
  dimensions: z.string().nullable(),
  attributes: z.array(z.object({ label_fr: z.string(), label_en: z.string(), value: z.string() })),
  suggested_price: z.number().nullable(),
});

export type Analysis = z.infer<typeof analysisSchema>;

const jsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "title_fr",
    "title_en",
    "description_fr",
    "description_en",
    "category",
    "condition",
    "brand",
    "dimensions",
    "attributes",
    "suggested_price",
  ],
  properties: {
    title_fr: { type: "string", description: "Titre court en français (max 80 caractères)." },
    title_en: { type: "string", description: "Short English title (max 80 characters)." },
    description_fr: { type: "string" },
    description_en: { type: "string" },
    category: { type: "string", enum: CATEGORIES.map((c) => c.id) },
    condition: { type: "string", enum: CONDITIONS.map((c) => c.id) },
    brand: { type: ["string", "null"] },
    dimensions: {
      type: ["string", "null"],
      description: "Dimensions in cm (e.g. '120 × 60 × 75 cm (L × P × H)'), prefixed with '≈' if estimated, null if unknown.",
    },
    attributes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label_fr", "label_en", "value"],
        properties: {
          label_fr: { type: "string" },
          label_en: { type: "string" },
          value: { type: "string" },
        },
      },
    },
    suggested_price: {
      type: ["number", "null"],
      description: "Indicative second-hand resale price in the requested currency, whole number, null if impossible to estimate.",
    },
  },
} as const;

function systemPrompt(currency: string) {
  return `You write second-hand marketplace listings from product photos.
Rules:
- Describe ONLY the product: what it is, key attributes (brand, model, material, color, features, included accessories) and dimensions.
- Minimalist, factual, neutral tone. No marketing language, no adjectives like "magnifique", "superbe", "amazing", no emojis, no calls to action, no shipping or payment info, no greetings.
- description_fr and description_en: 2 to 5 short lines of plain text (one fact group per line). Same facts in both languages.
- Never invent brand, model or exact dimensions. If dimensions are estimated from the photo, prefix with "≈". If unknown, use null and omit them from the descriptions.
- Note visible defects (scratches, stains, missing parts) factually.
- attributes: 2 to 6 key attributes (e.g. Matériau/Material, Couleur/Color, Modèle/Model).
- condition: choose from the photo; default to used_good when uncertain.
- suggested_price in ${currency}, realistic local second-hand value.
Use Canadian French (fr-CA) spelling for French.`;
}

async function imageUrlFor(photo: Photo) {
  if (!isLocalPhoto(photo)) return photo.url;
  const { bytes, contentType } = await readPhoto(photo);
  return `data:${contentType};base64,${bytes.toString("base64")}`;
}

function mockAnalysis(): Analysis {
  return {
    title_fr: "Chaise en bois",
    title_en: "Wooden chair",
    description_fr: "Chaise en bois massif, assise rembourrée.\nDimensions : ≈ 45 × 50 × 85 cm (L × P × H).\nLégères marques d'usure sur les pieds.",
    description_en: "Solid wood chair, padded seat.\nDimensions: ≈ 45 × 50 × 85 cm (W × D × H).\nLight wear marks on the legs.",
    category: "furniture",
    condition: "used_good",
    brand: null,
    dimensions: "≈ 45 × 50 × 85 cm (L × P × H)",
    attributes: [
      { label_fr: "Matériau", label_en: "Material", value: "Bois massif / Solid wood" },
      { label_fr: "Couleur", label_en: "Color", value: "Naturel / Natural" },
    ],
    suggested_price: 25,
  };
}

export async function analyzePhotos(
  photos: Photo[],
  opts: { currency: string; hint?: string },
): Promise<{ analysis: Analysis; model: string }> {
  if (photos.length === 0) throw new Error("Aucune photo à analyser.");

  if (process.env.AI_MOCK === "1") {
    return { analysis: mockAnalysis(), model: "mock" };
  }
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY n'est pas défini (ou définissez AI_MOCK=1 pour tester sans IA).");
  }

  const model = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
  const client = new OpenAI();
  const images = await Promise.all(photos.slice(0, MAX_IMAGES).map(imageUrlFor));

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.2,
    response_format: {
      type: "json_schema",
      json_schema: { name: "listing", strict: true, schema: jsonSchema },
    },
    messages: [
      { role: "system", content: systemPrompt(opts.currency) },
      {
        role: "user",
        content: [
          {
            type: "text",
            text: opts.hint
              ? `Seller notes (trust these over the photo): ${opts.hint}`
              : "Analyze these photos of a single product.",
          },
          ...images.map((url) => ({ type: "image_url" as const, image_url: { url, detail: "auto" as const } })),
        ],
      },
    ],
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) throw new Error("Réponse vide du modèle de vision.");
  const analysis = analysisSchema.parse(JSON.parse(content));
  return { analysis, model: completion.model ?? model };
}
