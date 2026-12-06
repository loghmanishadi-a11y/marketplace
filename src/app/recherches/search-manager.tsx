"use client";

import { useState } from "react";
import type { SavedSearch } from "@/db/schema";
import {
  describeSearch,
  marketplaceSearchUrl,
  RADIUS_OPTIONS_KM,
  searchLinks,
  type MarketplaceCity,
} from "@/lib/marketplace-search";

type SerializedSearch = Omit<SavedSearch, "createdAt"> & { createdAt: string };

type FormState = { keyword: string; minPrice: string; maxPrice: string; city: string; radiusKm: string };

const EMPTY_FORM: FormState = { keyword: "", minPrice: "", maxPrice: "", city: "", radiusKm: "" };

function toForm(s: SerializedSearch): FormState {
  return {
    keyword: s.keyword,
    minPrice: s.minPrice == null ? "" : String(s.minPrice),
    maxPrice: s.maxPrice == null ? "" : String(s.maxPrice),
    city: s.city ?? "",
    radiusKm: s.radiusKm == null ? "" : String(s.radiusKm),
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
  const [searches, setSearches] = useState(initialSearches);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          city: form.city || null,
          radiusKm: toNumber(form.radiusKm),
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

  // Searches without a city open Facebook around the user's own Marketplace location.
  function primaryUrl(s: SerializedSearch) {
    return marketplaceSearchUrl(s, s.city);
  }

  function openSelected() {
    // Must run synchronously inside the click handler, or browsers block every window.
    for (const s of searches) {
      if (selected.has(s.id)) window.open(primaryUrl(s), "_blank", "noopener,noreferrer");
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="card space-y-4">
        <h2 className="font-semibold">{editingId ? "Modifier la recherche" : "Ajouter un article recherché"}</h2>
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
          <div>
            <label className="label" htmlFor="city">
              Ville
            </label>
            <select id="city" className="input" value={form.city} onChange={(e) => set("city", e.target.value)}>
              <option value="">Toutes les villes ({cities.length})</option>
              {cities.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="radiusKm">
              Rayon
            </label>
            <select
              id="radiusKm"
              className="input"
              value={form.radiusKm}
              onChange={(e) => set("radiusKm", e.target.value)}
            >
              <option value="">Par défaut (Facebook)</option>
              {RADIUS_OPTIONS_KM.map((r) => (
                <option key={r} value={r}>
                  {r} km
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
              <button type="button" className="btn-fb" disabled={selected.size === 0} onClick={openSelected}>
                Ouvrir sur Facebook ({selected.size}) ↗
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
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <input
                    type="checkbox"
                    aria-label={`Sélectionner « ${s.keyword} »`}
                    checked={selected.has(s.id)}
                    onChange={() => toggle(s.id)}
                  />
                  <span className="min-w-0">
                    <a
                      href={primaryUrl(s)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block truncate font-medium text-[#1877F2] hover:underline"
                    >
                      {s.keyword} ↗
                    </a>
                    <span className="block text-xs text-zinc-500">{describeSearch(s, cities)}</span>
                    {!s.city && (
                      <span className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                        {searchLinks(s, cities).map((l) => (
                          <a
                            key={l.url}
                            href={l.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-zinc-600 underline hover:text-[#1877F2]"
                          >
                            {l.label}
                          </a>
                        ))}
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex gap-2">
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
