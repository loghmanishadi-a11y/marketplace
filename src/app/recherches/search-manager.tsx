"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SavedSearch } from "@/db/schema";
import {
  DEFAULT_RADIUS_KM,
  describeSearch,
  RADIUS_OPTIONS_KM,
  type MarketplaceCity,
} from "@/lib/marketplace-search";

type SerializedSearch = Omit<SavedSearch, "createdAt"> & { createdAt: string };

type FormState = { keyword: string; minPrice: string; maxPrice: string; radiusKm: string };

type Suggestion = {
  keyword: string;
  minPrice: number | null;
  maxPrice: number | null;
  rationale_fr: string;
};

const EMPTY_FORM: FormState = {
  keyword: "",
  minPrice: "",
  maxPrice: "",
  radiusKm: String(DEFAULT_RADIUS_KM),
};

function toForm(s: SerializedSearch): FormState {
  return {
    keyword: s.keyword,
    minPrice: s.minPrice == null ? "" : String(s.minPrice),
    maxPrice: s.maxPrice == null ? "" : String(s.maxPrice),
    radiusKm: String(s.radiusKm ?? DEFAULT_RADIUS_KM),
  };
}

function toNumber(v: string) {
  return v.trim() === "" ? null : Math.round(Number(v));
}

export function SearchManager({
  initialSearches,
  cities,
}: {
  initialSearches: SerializedSearch[];
  cities: MarketplaceCity[];
}) {
  const router = useRouter();
  const [searches, setSearches] = useState(initialSearches);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [specs, setSpecs] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [suggestError, setSuggestError] = useState<string | null>(null);
  const [suggestModel, setSuggestModel] = useState<string | null>(null);
  const [savingSuggestions, setSavingSuggestions] = useState(false);

  const allSelected = searches.length > 0 && searches.every((s) => selected.has(s.id));

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setError(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(editingId ? `/api/searches/${editingId}` : "/api/searches", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keyword: form.keyword,
          minPrice: toNumber(form.minPrice),
          maxPrice: toNumber(form.maxPrice),
          city: null,
          radiusKm: toNumber(form.radiusKm) ?? DEFAULT_RADIUS_KM,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Enregistrement impossible");
      const saved = data as SerializedSearch;
      setSearches((list) => (editingId ? list.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...list]));
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function askAi(e: React.FormEvent) {
    e.preventDefault();
    setSuggesting(true);
    setSuggestError(null);
    setSuggestions([]);
    setPicked(new Set());
    setSuggestModel(null);
    try {
      const res = await fetch("/api/searches/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ specs }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Suggestion impossible");
      const list = (data.suggestions ?? []) as Suggestion[];
      setSuggestions(list);
      setPicked(new Set(list.map((_, i) => i)));
      setSuggestModel(typeof data.model === "string" ? data.model : null);
    } catch (err) {
      setSuggestError(err instanceof Error ? err.message : String(err));
    } finally {
      setSuggesting(false);
    }
  }

  async function savePickedSuggestions() {
    const toSave = suggestions.filter((_, i) => picked.has(i));
    if (!toSave.length) return;
    setSavingSuggestions(true);
    setSuggestError(null);
    try {
      const created: SerializedSearch[] = [];
      for (const s of toSave) {
        const res = await fetch("/api/searches", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            keyword: s.keyword,
            minPrice: s.minPrice,
            maxPrice: s.maxPrice,
            city: null,
            radiusKm: DEFAULT_RADIUS_KM,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Enregistrement impossible");
        created.push(data as SerializedSearch);
      }
      setSearches((list) => [...created, ...list]);
      setSelected((sel) => {
        const next = new Set(sel);
        for (const c of created) next.add(c.id);
        return next;
      });
      setSuggestions([]);
      setPicked(new Set());
    } catch (err) {
      setSuggestError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingSuggestions(false);
    }
  }

  async function remove(s: SerializedSearch) {
    if (!confirm(`Supprimer la recherche « ${s.keyword} » ?`)) return;
    const res = await fetch(`/api/searches/${s.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Suppression impossible");
      return;
    }
    setSearches((list) => list.filter((x) => x.id !== s.id));
    setSelected((sel) => {
      const next = new Set(sel);
      next.delete(s.id);
      return next;
    });
    if (editingId === s.id) resetForm();
  }

  function toggle(id: string) {
    setSelected((sel) => {
      const next = new Set(sel);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(searches.map((s) => s.id)));
  }

  function togglePick(index: number) {
    setPicked((sel) => {
      const next = new Set(sel);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }

  function openResults() {
    const ids = searches.filter((s) => selected.has(s.id)).map((s) => s.id);
    if (ids.length) router.push(`/recherches/resultats?ids=${ids.join(",")}`);
  }

  return (
    <div className="space-y-6">
      <form onSubmit={askAi} className="card space-y-4">
        <div>
          <h2 className="font-semibold">Décrire mon besoin (IA)</h2>
          <p className="mt-1 text-sm text-zinc-600">
            Décrivez l&apos;article voulu (type, marque, taille, budget…). L&apos;IA propose plusieurs mots-clés courts
            optimisés pour Facebook Marketplace. Les recherches s&apos;ouvriront autour de{" "}
            <strong>votre position GPS</strong>, rayon <strong>{DEFAULT_RADIUS_KM} km</strong>.
          </p>
        </div>
        <div>
          <label className="label" htmlFor="specs">
            Spécifications
          </label>
          <textarea
            id="specs"
            className="input min-h-28"
            placeholder="ex. Table de salle à manger en chêne massif, 6 à 8 places, bon état, budget 150 à 400 $"
            value={specs}
            onChange={(e) => setSpecs(e.target.value)}
            required
            maxLength={2000}
          />
        </div>
        {suggestError && <p className="text-sm text-red-700">{suggestError}</p>}
        <button type="submit" className="btn-primary" disabled={suggesting || !specs.trim()}>
          {suggesting ? "Génération…" : "Proposer des recherches"}
        </button>

        {suggestions.length > 0 && (
          <div className="space-y-3 border-t border-zinc-100 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">
                Suggestions{suggestModel ? ` · ${suggestModel}` : ""}
              </h3>
              <button
                type="button"
                className="btn-fb"
                disabled={savingSuggestions || picked.size === 0}
                onClick={() => void savePickedSuggestions()}
              >
                {savingSuggestions
                  ? "Enregistrement…"
                  : `Enregistrer la sélection (${picked.size})`}
              </button>
            </div>
            <ul className="divide-y divide-zinc-100">
              {suggestions.map((s, i) => (
                <li key={`${s.keyword}-${i}`} className="flex items-start gap-3 py-3">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={picked.has(i)}
                    onChange={() => togglePick(i)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{s.keyword}</p>
                    <p className="text-xs text-zinc-500">
                      {[
                        s.minPrice != null || s.maxPrice != null
                          ? `${s.minPrice ?? "…"} $ – ${s.maxPrice ?? "…"} $`
                          : null,
                        `rayon ${DEFAULT_RADIUS_KM} km · autour de moi`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="mt-1 text-sm text-zinc-600">{s.rationale_fr}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </form>

      <form onSubmit={submit} className="card space-y-4">
        <h2 className="font-semibold">{editingId ? "Modifier la recherche" : "Ajouter un mot-clé manuellement"}</h2>
        <p className="text-sm text-zinc-600">
          Pas besoin de choisir une ville : à l&apos;ouverture, le site utilise votre géolocalisation (rayon{" "}
          {DEFAULT_RADIUS_KM} km par défaut).
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="keyword">
              Mot-clé
            </label>
            <input
              id="keyword"
              className="input"
              placeholder="ex. vélo de route, table en bois, iPhone 15"
              value={form.keyword}
              onChange={(e) => set("keyword", e.target.value)}
              required
              maxLength={120}
            />
          </div>
          <div>
            <label className="label" htmlFor="minPrice">
              Prix minimum ($, facultatif)
            </label>
            <input
              id="minPrice"
              className="input"
              type="number"
              min={0}
              step={1}
              value={form.minPrice}
              onChange={(e) => set("minPrice", e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="maxPrice">
              Prix maximum ($, facultatif)
            </label>
            <input
              id="maxPrice"
              className="input"
              type="number"
              min={0}
              step={1}
              value={form.maxPrice}
              onChange={(e) => set("maxPrice", e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="radiusKm">
              Rayon autour de moi
            </label>
            <select
              id="radiusKm"
              className="input"
              value={form.radiusKm}
              onChange={(e) => set("radiusKm", e.target.value)}
            >
              {RADIUS_OPTIONS_KM.map((r) => (
                <option key={r} value={r}>
                  {r} km{r === DEFAULT_RADIUS_KM ? " (recommandé)" : ""}
                </option>
              ))}
            </select>
          </div>
        </div>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Enregistrement…" : editingId ? "Enregistrer les modifications" : "Ajouter"}
          </button>
          {editingId && (
            <button type="button" className="btn-secondary" onClick={resetForm}>
              Annuler
            </button>
          )}
        </div>
      </form>

      <section className="card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Articles recherchés ({searches.length})</h2>
          {searches.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} />
                Tout sélectionner
              </label>
              <button type="button" className="btn-fb" disabled={selected.size === 0} onClick={openResults}>
                Voir les résultats ({selected.size})
              </button>
            </div>
          )}
        </div>

        {searches.length === 0 ? (
          <p className="text-sm text-zinc-600">Aucune recherche enregistrée pour l&apos;instant.</p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {searches.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={selected.has(s.id)} onChange={() => toggle(s.id)} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{s.keyword}</span>
                    <span className="block text-xs text-zinc-500">{describeSearch(s, cities)}</span>
                  </span>
                </label>
                <div className="flex gap-2">
                  <Link href={`/recherches/resultats?ids=${s.id}`} className="btn-secondary py-1.5">
                    Résultats
                  </Link>
                  <button
                    type="button"
                    className="btn-secondary py-1.5"
                    onClick={() => {
                      setEditingId(s.id);
                      setForm(toForm(s));
                      setError(null);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    Modifier
                  </button>
                  <button type="button" className="btn-danger py-1.5" onClick={() => remove(s)}>
                    Supprimer
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
