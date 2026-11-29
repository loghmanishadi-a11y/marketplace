"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Attribute, Listing, Photo } from "@/db/schema";
import { CATEGORIES, CONDITIONS, formatPrice } from "@/lib/catalog";
import { ACCEPTED_TYPES, uploadPhoto } from "@/lib/upload-client";
import type { UploadMode } from "@/lib/upload-mode";

type SerializedListing = Omit<Listing, "createdAt" | "updatedAt" | "analyzedAt" | "locationConfirmed" | "publishedAt"> & {
  locationConfirmed: string | null;
  analyzedAt: string | null;
};

type FormState = {
  titleFr: string;
  titleEn: string;
  descriptionFr: string;
  descriptionEn: string;
  category: string;
  condition: string;
  brand: string;
  dimensions: string;
  attributes: Attribute[];
  price: string;
  currency: string;
  address: string;
  city: string;
  postalCode: string;
  latitude: number | null;
  longitude: number | null;
  locationConfirmed: boolean;
  photos: Photo[];
};

function toForm(l: SerializedListing): FormState {
  return {
    titleFr: l.titleFr,
    titleEn: l.titleEn,
    descriptionFr: l.descriptionFr,
    descriptionEn: l.descriptionEn,
    category: l.category ?? "misc",
    condition: l.condition ?? "used_good",
    brand: l.brand ?? "",
    dimensions: l.dimensions ?? "",
    attributes: l.attributes,
    price: l.price == null ? "" : String(l.price),
    currency: l.currency,
    address: l.address ?? "",
    city: l.city ?? "",
    postalCode: l.postalCode ?? "",
    latitude: l.latitude,
    longitude: l.longitude,
    locationConfirmed: Boolean(l.locationConfirmed),
    photos: l.photos,
  };
}

export function EditForm({ listing, uploadMode }: { listing: SerializedListing; uploadMode: UploadMode }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(() => toForm(listing));
  const [suggestedPrice, setSuggestedPrice] = useState(listing.suggestedPrice);
  const [aiModel, setAiModel] = useState(listing.aiModel);
  const [busy, setBusy] = useState<null | "save" | "analyze" | "upload" | "locate" | "delete">(null);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  function setLocation<K extends "address" | "city" | "postalCode">(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value, locationConfirmed: false }));
  }

  async function reanalyze() {
    setError(null);
    setBusy("analyze");
    try {
      const res = await fetch(`/api/listings/${listing.id}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hint: hint || undefined }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setForm((f) => ({
        ...toForm(json),
        photos: f.photos,
        price: f.price || (json.price == null ? "" : String(json.price)),
        address: f.address,
        city: f.city,
        postalCode: f.postalCode,
        latitude: f.latitude,
        longitude: f.longitude,
        locationConfirmed: f.locationConfirmed,
      }));
      setSuggestedPrice(json.suggestedPrice);
      setAiModel(json.aiModel);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function addPhotos(files: FileList) {
    setError(null);
    setBusy("upload");
    try {
      const uploaded = await Promise.all(Array.from(files).map((f) => uploadPhoto(f, uploadMode)));
      setForm((f) => ({ ...f, photos: [...f.photos, ...uploaded].slice(0, 20) }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  function useMyPosition() {
    if (!navigator.geolocation) return setError("Géolocalisation non disponible dans ce navigateur.");
    setBusy("locate");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({
          ...f,
          latitude: Number(pos.coords.latitude.toFixed(5)),
          longitude: Number(pos.coords.longitude.toFixed(5)),
          locationConfirmed: false,
        }));
        setBusy(null);
      },
      (err) => {
        setError(`Position refusée : ${err.message}`);
        setBusy(null);
      },
      { enableHighAccuracy: false, timeout: 10_000 },
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy("save");
    try {
      const res = await fetch(`/api/listings/${listing.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          price: form.price === "" ? null : Math.round(Number(form.price)),
          attributes: form.attributes.filter((a) => a.value.trim()),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      router.push(`/listings/${listing.id}/publish`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(null);
    }
  }

  async function remove() {
    if (!confirm("Supprimer définitivement cette annonce et ses photos ?")) return;
    setBusy("delete");
    await fetch(`/api/listings/${listing.id}`, { method: "DELETE" });
    router.push("/");
    router.refresh();
  }

  const mapUrl =
    form.latitude != null && form.longitude != null
      ? `https://www.openstreetmap.org/?mlat=${form.latitude}&mlon=${form.longitude}#map=15/${form.latitude}/${form.longitude}`
      : null;

  return (
    <form onSubmit={save} className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <section className="space-y-4">
        <div className="card space-y-3">
          <h2 className="font-semibold">Photos</h2>
          <ul className="grid grid-cols-3 gap-2">
            {form.photos.map((p, i) => (
              <li key={p.url} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className="aspect-square w-full rounded-lg object-cover" />
                <div className="absolute inset-x-1 bottom-1 flex justify-between gap-1">
                  {i === 0 ? (
                    <span className="badge bg-white/90 text-zinc-800">Principale</span>
                  ) : (
                    <button
                      type="button"
                      className="badge bg-white/90 text-zinc-800 hover:bg-white"
                      onClick={() => set("photos", [p, ...form.photos.filter((_, j) => j !== i)])}
                    >
                      ★ Principale
                    </button>
                  )}
                  {form.photos.length > 1 && (
                    <button
                      type="button"
                      className="badge bg-white/90 text-red-700 hover:bg-white"
                      onClick={() => set("photos", form.photos.filter((_, j) => j !== i))}
                    >
                      ×
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPTED_TYPES}
            multiple
            className="hidden"
            onChange={(e) => e.target.files && addPhotos(e.target.files)}
          />
          <button type="button" className="btn-secondary w-full" disabled={!!busy} onClick={() => fileRef.current?.click()}>
            {busy === "upload" ? "Téléversement…" : "+ Ajouter des photos"}
          </button>
        </div>

        <div className="card space-y-3">
          <h2 className="font-semibold">Analyse IA</h2>
          <p className="text-xs text-zinc-500">
            {aiModel ? `Dernière analyse : ${aiModel}.` : "Pas encore analysée."} Relancer remplace titres, descriptions,
            catégorie, état et attributs (pas le prix saisi ni l&apos;emplacement).
          </p>
          <input
            className="input"
            placeholder="Précisions (marque, dimensions mesurées…)"
            value={hint}
            onChange={(e) => setHint(e.target.value)}
          />
          <button type="button" className="btn-secondary w-full" disabled={!!busy} onClick={reanalyze}>
            {busy === "analyze" ? "Analyse en cours…" : "Relancer l'analyse IA"}
          </button>
        </div>
      </section>

      <section className="space-y-4">
        <div className="card grid gap-4 sm:grid-cols-2">
          <Field label="Titre (FR)">
            <input className="input" value={form.titleFr} maxLength={120} onChange={(e) => set("titleFr", e.target.value)} />
          </Field>
          <Field label="Title (EN)">
            <input className="input" value={form.titleEn} maxLength={120} onChange={(e) => set("titleEn", e.target.value)} />
          </Field>
          <Field label="Description (FR)" wide>
            <textarea
              className="input min-h-32 font-mono text-[13px]"
              value={form.descriptionFr}
              onChange={(e) => set("descriptionFr", e.target.value)}
            />
          </Field>
          <Field label="Description (EN)" wide>
            <textarea
              className="input min-h-32 font-mono text-[13px]"
              value={form.descriptionEn}
              onChange={(e) => set("descriptionEn", e.target.value)}
            />
          </Field>
          <Field label="Catégorie">
            <select className="input" value={form.category} onChange={(e) => set("category", e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fr} / {c.en}
                </option>
              ))}
            </select>
          </Field>
          <Field label="État">
            <select className="input" value={form.condition} onChange={(e) => set("condition", e.target.value)}>
              {CONDITIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fr} / {c.en}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Marque">
            <input className="input" value={form.brand} onChange={(e) => set("brand", e.target.value)} />
          </Field>
          <Field label="Dimensions">
            <input
              className="input"
              placeholder="ex. 120 × 60 × 75 cm"
              value={form.dimensions}
              onChange={(e) => set("dimensions", e.target.value)}
            />
          </Field>
          <Field label="Prix">
            <div className="flex gap-2">
              <input
                className="input"
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={form.price}
                onChange={(e) => set("price", e.target.value)}
              />
              <select className="input w-24" value={form.currency} onChange={(e) => set("currency", e.target.value)}>
                {["CAD", "USD", "EUR"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            {suggestedPrice != null && (
              <p className="mt-1 text-xs text-zinc-500">
                Suggestion IA : {formatPrice(suggestedPrice, form.currency)}{" "}
                <button type="button" className="underline" onClick={() => set("price", String(suggestedPrice))}>
                  appliquer
                </button>
              </p>
            )}
          </Field>

          <div className="sm:col-span-2">
            <span className="label">Attributs</span>
            <ul className="space-y-2">
              {form.attributes.map((a, i) => (
                <li key={i} className="grid grid-cols-[1fr_1fr_1.4fr_auto] gap-2">
                  {(["labelFr", "labelEn", "value"] as const).map((k) => (
                    <input
                      key={k}
                      className="input"
                      placeholder={k === "labelFr" ? "Libellé FR" : k === "labelEn" ? "Label EN" : "Valeur"}
                      value={a[k]}
                      onChange={(e) =>
                        set(
                          "attributes",
                          form.attributes.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)),
                        )
                      }
                    />
                  ))}
                  <button
                    type="button"
                    className="btn-secondary px-3"
                    onClick={() => set("attributes", form.attributes.filter((_, j) => j !== i))}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="mt-2 text-sm underline"
              onClick={() => set("attributes", [...form.attributes, { labelFr: "", labelEn: "", value: "" }])}
            >
              + Ajouter un attribut
            </button>
          </div>
        </div>

        <div className="card grid gap-4 sm:grid-cols-2">
          <h2 className="font-semibold sm:col-span-2">Emplacement de l&apos;article</h2>
          <Field label="Adresse (privée, non publiée)" wide>
            <input className="input" value={form.address} onChange={(e) => setLocation("address", e.target.value)} />
          </Field>
          <Field label="Ville / quartier (publié)">
            <input className="input" value={form.city} onChange={(e) => setLocation("city", e.target.value)} />
          </Field>
          <Field label="Code postal">
            <input className="input" value={form.postalCode} onChange={(e) => setLocation("postalCode", e.target.value)} />
          </Field>
          <div className="flex flex-wrap items-center gap-3 text-sm sm:col-span-2">
            <button type="button" className="btn-secondary" disabled={!!busy} onClick={useMyPosition}>
              {busy === "locate" ? "Localisation…" : "Utiliser ma position"}
            </button>
            {mapUrl && (
              <a href={mapUrl} target="_blank" rel="noreferrer" className="underline">
                Voir {form.latitude}, {form.longitude} sur la carte
              </a>
            )}
          </div>
          <label className="flex items-start gap-2 rounded-lg bg-zinc-50 p-3 text-sm sm:col-span-2">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={form.locationConfirmed}
              onChange={(e) => set("locationConfirmed", e.target.checked)}
            />
            <span>
              Je confirme que l&apos;emplacement ci-dessus est correct. Seuls la ville et le code postal apparaissent dans
              les textes publiés.
            </span>
          </label>
        </div>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" className="btn-danger" disabled={!!busy} onClick={remove}>
            Supprimer
          </button>
          <button type="submit" className="btn-primary" disabled={!!busy || !form.locationConfirmed}>
            {busy === "save" ? "Enregistrement…" : "Enregistrer et continuer →"}
          </button>
        </div>
      </section>
    </form>
  );
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={`block ${wide ? "sm:col-span-2" : ""}`}>
      <span className="label">{label}</span>
      {children}
    </label>
  );
}
