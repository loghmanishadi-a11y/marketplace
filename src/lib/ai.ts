import "server-only";
import OpenAI, { APIError } from "openai";
import { z } from "zod";
import type { Photo } from "@/db/schema";
import { CATEGORIES, CONDITIONS } from "./catalog";
import { isLocalPhoto, readPhoto } from "./storage";

const MAX_IMAGES = 6;
// Gemini rejects requests above ~20 MB; images are sent inline as base64 (+33 %).
const GEMINI_INLINE_BUDGET = 12 * 1024 * 1024;
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";
const OPENAI_DEFAULT_MODEL = "gpt-4o-mini";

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

export type AiProvider = "mock" | "openai" | "gemini";

function env(name: string) {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

function geminiKey() {
  return env("GEMINI_API_KEY") ?? env("GOOGLE_API_KEY");
}

// OPENAI_API_KEY wins when both keys are set.
export function aiConfig(): { provider: AiProvider; model: string; keySource: string | null } | null {
  if (process.env.AI_MOCK === "1") return { provider: "mock", model: "mock", keySource: null };
  if (env("OPENAI_API_KEY")) {
    return { provider: "openai", model: env("OPENAI_MODEL") ?? OPENAI_DEFAULT_MODEL, keySource: "OPENAI_API_KEY" };
  }
  const key = geminiKey();
  if (key) {
    return {
      provider: "gemini",
      model: env("GEMINI_MODEL") ?? GEMINI_DEFAULT_MODEL,
      keySource: env("GEMINI_API_KEY") ? "GEMINI_API_KEY" : "GOOGLE_API_KEY",
    };
  }
  return null;
}

async function dataUrl(photo: Photo) {
  const { bytes, contentType } = await readPhoto(photo);
  return { url: `data:${contentType};base64,${bytes.toString("base64")}`, size: bytes.length };
}

async function imageUrls(photos: Photo[], provider: AiProvider) {
  const selected = photos.slice(0, MAX_IMAGES);
  if (provider !== "gemini") {
    return Promise.all(selected.map(async (p) => (isLocalPhoto(p) ? (await dataUrl(p)).url : p.url)));
  }
  // The Gemini OpenAI-compatible endpoint only accepts inline base64 images.
  const urls: string[] = [];
  let total = 0;
  for (const photo of selected) {
    const { url, size } = await dataUrl(photo);
    if (urls.length > 0 && total + size > GEMINI_INLINE_BUDGET) break;
    if (size > GEMINI_INLINE_BUDGET) {
      throw new Error("Photo trop volumineuse pour Gemini (plus de 12 Mo) : réduisez sa taille et réessayez.");
    }
    urls.push(url);
    total += size;
  }
  return urls;
}

function friendlyError(error: unknown, provider: AiProvider, model: string): Error {
  if (!(error instanceof APIError) || error.status === undefined) {
    return error instanceof Error ? error : new Error(String(error));
  }
  const name = provider === "gemini" ? "Gemini" : "OpenAI";
  switch (error.status) {
    case 429:
      return new Error(
        provider === "gemini"
          ? "Quota gratuit Gemini atteint (trop de requêtes par minute ou limite quotidienne). Patientez une minute puis relancez l'analyse ; le quota quotidien se réinitialise à minuit, heure du Pacifique. Suivi : https://aistudio.google.com/rate-limit"
          : "Quota OpenAI dépassé ou crédit épuisé. Vérifiez la facturation sur https://platform.openai.com/settings/organization/billing puis relancez l'analyse.",
      );
    case 401:
    case 403:
      return new Error(`Clé API ${name} refusée (${error.status}). Vérifiez la variable ${provider === "gemini" ? "GEMINI_API_KEY" : "OPENAI_API_KEY"} puis redéployez.`);
    case 404:
      return new Error(
        `Modèle ${name} « ${model} » introuvable ou non disponible pour cette clé. Définissez ${provider === "gemini" ? "GEMINI_MODEL" : "OPENAI_MODEL"} avec un modèle valide.`,
      );
    default:
      return new Error(`Erreur ${name} (${error.status}) : ${error.message}`);
  }
}

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

const text = (value: unknown) => (typeof value === "string" ? value : value == null ? "" : String(value));
const nullableText = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);

// Used when the provider ignored the strict schema (JSON mode fallback): coerce near-misses
// instead of failing the whole analysis on a single malformed field.
function normalize(raw: unknown): Analysis {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const price = typeof r.suggested_price === "string" ? Number(r.suggested_price.replace(/[^\d.]/g, "")) : r.suggested_price;
  return analysisSchema.parse({
    title_fr: text(r.title_fr),
    title_en: text(r.title_en),
    description_fr: text(r.description_fr),
    description_en: text(r.description_en),
    category: pick(r.category, CATEGORIES.map((c) => c.id), "misc"),
    condition: pick(r.condition, CONDITIONS.map((c) => c.id), "used_good"),
    brand: nullableText(r.brand),
    dimensions: nullableText(r.dimensions),
    attributes: Array.isArray(r.attributes)
      ? r.attributes
          .filter((a): a is Record<string, unknown> => Boolean(a) && typeof a === "object")
          .map((a) => ({ label_fr: text(a.label_fr), label_en: text(a.label_en), value: text(a.value) }))
      : [],
    suggested_price: typeof price === "number" && Number.isFinite(price) ? Math.round(price) : null,
  });
}

function parseJson(content: string) {
  const trimmed = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(trimmed);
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

  const config = aiConfig();
  if (!config) {
    throw new Error(
      "Aucune clé d'IA configurée : définissez GEMINI_API_KEY (gratuit, https://aistudio.google.com/apikey) ou OPENAI_API_KEY, puis redéployez. AI_MOCK=1 permet de tester sans IA.",
    );
  }
  if (config.provider === "mock") return { analysis: mockAnalysis(), model: "mock" };

  const { provider, model } = config;
  const client =
    provider === "gemini"
      ? new OpenAI({ apiKey: geminiKey(), baseURL: env("GEMINI_BASE_URL") ?? GEMINI_BASE_URL, maxRetries: 1 })
      : new OpenAI({ maxRetries: 1 });

  const images = await imageUrls(photos, provider);
  const userContent = [
    {
      type: "text" as const,
      text: opts.hint ? `Seller notes (trust these over the photo): ${opts.hint}` : "Analyze these photos of a single product.",
    },
    ...images.map((url) => ({
      type: "image_url" as const,
      image_url: provider === "gemini" ? { url } : { url, detail: "auto" as const },
    })),
  ];
  const base = {
    model,
    // Gemini 3+ models are tuned for the default temperature; lower values can cause loops.
    ...(provider === "openai" ? { temperature: 0.2 } : { reasoning_effort: "low" as const }),
  };

  try {
    let completion;
    let strict = true;
    try {
      completion = await client.chat.completions.create({
        ...base,
        response_format: { type: "json_schema", json_schema: { name: "listing", strict: true, schema: jsonSchema } },
        messages: [
          { role: "system", content: systemPrompt(opts.currency) },
          { role: "user", content: userContent },
        ],
      });
    } catch (error) {
      if (!(error instanceof APIError) || error.status !== 400) throw error;
      // Some models/endpoints reject strict json_schema: retry in JSON mode with the schema in the prompt.
      strict = false;
      completion = await client.chat.completions.create({
        model,
        ...(provider === "openai" ? { temperature: 0.2 } : {}),
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `${systemPrompt(opts.currency)}\nReply with a single JSON object matching this JSON Schema, and nothing else:\n${JSON.stringify(jsonSchema)}`,
          },
          { role: "user", content: userContent },
        ],
      });
    }

    const content = completion.choices[0]?.message?.content;
    if (!content) throw new Error("Réponse vide du modèle de vision.");
    const parsed = parseJson(content);
    const result = strict ? analysisSchema.safeParse(parsed) : null;
    const analysis = result?.success ? result.data : normalize(parsed);
    return { analysis, model: completion.model ?? model };
  } catch (error) {
    throw friendlyError(error, provider, model);
  }
}

export const searchSuggestionSchema = z.object({
  suggestions: z
    .array(
      z.object({
        keyword: z.string().trim().min(1).max(120),
        minPrice: z.number().int().min(0).nullable(),
        maxPrice: z.number().int().min(0).nullable(),
        rationale_fr: z.string().max(200),
      }),
    )
    .min(1)
    .max(8),
});

export type SearchSuggestions = z.infer<typeof searchSuggestionSchema>;

const searchSuggestJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["suggestions"],
  properties: {
    suggestions: {
      type: "array",
      minItems: 1,
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["keyword", "minPrice", "maxPrice", "rationale_fr"],
        properties: {
          keyword: {
            type: "string",
            description: "Short Marketplace search query (2–6 words), no full sentences.",
          },
          minPrice: { type: ["integer", "null"] },
          maxPrice: { type: ["integer", "null"] },
          rationale_fr: {
            type: "string",
            description: "One short French sentence explaining why this query helps.",
          },
        },
      },
    },
  },
} as const;

function searchSuggestSystemPrompt() {
  return `You turn a buyer's item specifications into Facebook Marketplace search queries.
Rules:
- Output 3 to 6 complementary short keyword queries (not long sentences).
- Marketplace ranks short queries better: product type + key attribute (brand, model, material, size).
- Include both Canadian French and English variants when useful (Québec listings are bilingual).
- Prefer concrete nouns over adjectives ("table chêne 6 places", not "belle table en bois").
- Extract minPrice/maxPrice from the specs when stated; otherwise null. Prices in CAD whole dollars.
- Do not invent a brand/model that the user did not mention.
- Cover synonyms and alternate phrasings so the buyer does not miss listings.
- rationale_fr: one short Canadian-French sentence.`;
}

function mockSearchSuggestions(specs: string): SearchSuggestions {
  const snippet = specs.trim().slice(0, 40) || "article";
  return {
    suggestions: [
      {
        keyword: snippet,
        minPrice: null,
        maxPrice: null,
        rationale_fr: "Requête de base tirée de votre description (mode démo sans IA).",
      },
      {
        keyword: `${snippet} occasion`,
        minPrice: null,
        maxPrice: null,
        rationale_fr: "Variante « occasion » pour élargir les annonces (mode démo).",
      },
    ],
  };
}

function normalizeSuggestions(raw: unknown): SearchSuggestions {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const list = Array.isArray(r.suggestions) ? r.suggestions : [];
  const suggestions = list
    .filter((s): s is Record<string, unknown> => Boolean(s) && typeof s === "object")
    .map((s) => {
      const min =
        typeof s.minPrice === "number"
          ? Math.round(s.minPrice)
          : typeof s.minPrice === "string"
            ? Math.round(Number(s.minPrice.replace(/[^\d.]/g, "")))
            : null;
      const max =
        typeof s.maxPrice === "number"
          ? Math.round(s.maxPrice)
          : typeof s.maxPrice === "string"
            ? Math.round(Number(s.maxPrice.replace(/[^\d.]/g, "")))
            : null;
      return {
        keyword: text(s.keyword).slice(0, 120),
        minPrice: min != null && Number.isFinite(min) && min >= 0 ? min : null,
        maxPrice: max != null && Number.isFinite(max) && max >= 0 ? max : null,
        rationale_fr: text(s.rationale_fr).slice(0, 200) || "Variante de recherche proposée.",
      };
    })
    .filter((s) => s.keyword.trim().length > 0)
    .slice(0, 8);
  return searchSuggestionSchema.parse({ suggestions });
}

/** From free-text buyer specs → short Marketplace keyword suggestions (+ optional price bounds). */
export async function suggestMarketplaceSearches(
  specs: string,
): Promise<{ suggestions: SearchSuggestions["suggestions"]; model: string }> {
  const trimmed = specs.trim();
  if (!trimmed) throw new Error("Décrivez l'article recherché.");
  if (trimmed.length > 2000) throw new Error("Description trop longue (max 2000 caractères).");

  const config = aiConfig();
  if (!config) {
    throw new Error(
      "Aucune clé d'IA configurée : définissez GEMINI_API_KEY (gratuit) ou OPENAI_API_KEY, puis redéployez. AI_MOCK=1 permet de tester sans IA.",
    );
  }
  if (config.provider === "mock") {
    return { suggestions: mockSearchSuggestions(trimmed).suggestions, model: "mock" };
  }

  const { provider, model } = config;
  const client =
    provider === "gemini"
      ? new OpenAI({ apiKey: geminiKey(), baseURL: env("GEMINI_BASE_URL") ?? GEMINI_BASE_URL, maxRetries: 1 })
      : new OpenAI({ maxRetries: 1 });

  const base = {
    model,
    ...(provider === "openai" ? { temperature: 0.3 } : { reasoning_effort: "low" as const }),
  };

  try {
    let completion;
    let strict = true;
    try {
      completion = await client.chat.completions.create({
        ...base,
        response_format: {
          type: "json_schema",
          json_schema: { name: "marketplace_searches", strict: true, schema: searchSuggestJsonSchema },
        },
        messages: [
          { role: "system", content: searchSuggestSystemPrompt() },
          { role: "user", content: `Buyer specifications:\n${trimmed}` },
        ],
      });
    } catch (error) {
      if (!(error instanceof APIError) || error.status !== 400) throw error;
      strict = false;
      completion = await client.chat.completions.create({
        model,
        ...(provider === "openai" ? { temperature: 0.3 } : {}),
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `${searchSuggestSystemPrompt()}\nReply with a single JSON object matching this JSON Schema, and nothing else:\n${JSON.stringify(searchSuggestJsonSchema)}`,
          },
          { role: "user", content: `Buyer specifications:\n${trimmed}` },
        ],
      });
    }

    const content = completion.choices[0]?.message?.content;
    if (!content) throw new Error("Réponse vide du modèle.");
    const parsed = parseJson(content);
    const result = strict ? searchSuggestionSchema.safeParse(parsed) : null;
    const data = result?.success ? result.data : normalizeSuggestions(parsed);
    return { suggestions: data.suggestions, model: completion.model ?? model };
  } catch (error) {
    throw friendlyError(error, provider, model);
  }
}
