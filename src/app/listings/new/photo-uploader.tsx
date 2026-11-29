"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ACCEPTED_TYPES, uploadPhoto } from "@/lib/upload-client";
import { BLOB_MISSING_TEXT, type UploadMode } from "@/lib/upload-mode";

type Item = { file: File; preview: string };

export function PhotoUploader({ mode }: { mode: UploadMode }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [hint, setHint] = useState("");
  const [phase, setPhase] = useState<"idle" | "uploading" | "analyzing">("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => () => itemsRef.current.forEach((i) => URL.revokeObjectURL(i.preview)), []);

  function addFiles(files: FileList | File[]) {
    const all = Array.from(files);
    const accepted = all.filter((f) => ACCEPTED_TYPES.split(",").includes(f.type));
    setError(accepted.length < all.length ? "Formats acceptés : JPEG, PNG, WebP." : null);
    setItems((prev) => [...prev, ...accepted.map((file) => ({ file, preview: URL.createObjectURL(file) }))].slice(0, 20));
  }

  function remove(index: number) {
    URL.revokeObjectURL(items[index].preview);
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  async function submit(analyze: boolean) {
    setError(null);
    setPhase("uploading");
    try {
      const done: number[] = items.map(() => 0);
      const photos = await Promise.all(
        items.map((item, i) =>
          uploadPhoto(item.file, mode, (pct) => {
            done[i] = pct;
            setProgress(Math.round(done.reduce((a, b) => a + b, 0) / items.length));
          }),
        ),
      );
      setPhase(analyze ? "analyzing" : "uploading");
      const res = await fetch("/api/listings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photos, hint: hint || undefined, analyze }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Erreur serveur");
      const query = json.analysisError ? `?analysisError=${encodeURIComponent(json.analysisError)}` : "";
      router.push(`/listings/${json.listing.id}${query}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("idle");
    }
  }

  const busy = phase !== "idle";

  return (
    <div className="space-y-5">
      {mode === "unavailable" && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          {BLOB_MISSING_TEXT}{" "}
          <a className="underline" href="/api/health" target="_blank">
            Voir le diagnostic
          </a>
        </p>
      )}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`card flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed py-12 text-center transition ${
          dragging ? "border-zinc-900 bg-zinc-50" : "border-zinc-300"
        }`}
      >
        <p className="font-medium">Glissez vos photos ici ou cliquez pour choisir</p>
        <p className="text-xs text-zinc-500">JPEG, PNG ou WebP · jusqu&apos;à 20 photos · 20 Mo max chacune</p>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          multiple
          className="hidden"
          onChange={(e) => e.target.files && addFiles(e.target.files)}
        />
      </div>

      {items.length > 0 && (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {items.map((item, i) => (
            <li key={item.preview} className="group relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.preview} alt="" className="aspect-square w-full rounded-lg object-cover" />
              {i === 0 && <span className="badge absolute top-1 left-1 bg-white/90 text-zinc-800">Principale</span>}
              {!busy && (
                <button
                  type="button"
                  onClick={() => remove(i)}
                  className="absolute top-1 right-1 rounded-full bg-white/90 px-2 text-sm text-zinc-700 shadow hover:bg-white"
                  aria-label="Retirer"
                >
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <div>
        <label className="label" htmlFor="hint">
          Précisions pour l&apos;IA (facultatif)
        </label>
        <input
          id="hint"
          className="input"
          placeholder="ex. marque IKEA, modèle Lack, 90 × 55 cm, petite rayure"
          value={hint}
          onChange={(e) => setHint(e.target.value)}
          disabled={busy}
        />
      </div>

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={items.length === 0 || busy} onClick={() => submit(true)}>
          {phase === "uploading" && `Téléversement… ${progress}%`}
          {phase === "analyzing" && "Analyse IA en cours…"}
          {phase === "idle" && "Téléverser et analyser"}
        </button>
        <button className="btn-secondary" disabled={items.length === 0 || busy} onClick={() => submit(false)}>
          Téléverser sans IA
        </button>
        {mode === "local" && (
          <span className="text-xs text-amber-700">
            Mode local : photos enregistrées dans <code>.uploads/</code> (aucun Blob store configuré).
          </span>
        )}
      </div>
    </div>
  );
}
