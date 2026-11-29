"use client";

import { useCallback, useEffect, useState } from "react";

type PagesResponse = {
  configured: boolean;
  connected: boolean;
  user?: { name: string };
  pages: { id: string; name: string; canPost: boolean }[];
  error?: string;
};

export function FacebookPanel({
  listingId,
  defaultMessage,
  publishedPostId,
  initialError,
}: {
  listingId: string;
  defaultMessage: string;
  publishedPostId: string | null;
  initialError: string | null;
}) {
  const [state, setState] = useState<PagesResponse | null>(null);
  const [pageId, setPageId] = useState("");
  const [message, setMessage] = useState(defaultMessage);
  const [error, setError] = useState<string | null>(initialError);
  const [publishing, setPublishing] = useState(false);
  const [postUrl, setPostUrl] = useState<string | null>(
    publishedPostId ? `https://www.facebook.com/${publishedPostId}` : null,
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/facebook/pages", { cache: "no-store" });
    const json = (await res.json()) as PagesResponse;
    if (!res.ok) setError(json.error ?? "Impossible de lister vos Pages.");
    setState(json);
    setPageId((prev) => prev || json.pages.find((p) => p.canPost)?.id || "");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function publish() {
    setError(null);
    setPublishing(true);
    try {
      const res = await fetch(`/api/listings/${listingId}/facebook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageId, message }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setPostUrl(json.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPublishing(false);
    }
  }

  async function logout() {
    await fetch("/api/facebook/logout", { method: "POST" });
    setPageId("");
    await load();
  }

  const loginHref = `/api/facebook/login?returnTo=${encodeURIComponent(`/listings/${listingId}/publish`)}`;

  return (
    <section className="card space-y-4">
      <div>
        <h2 className="font-semibold">Publier sur une Page Facebook</h2>
        <p className="mt-1 text-sm text-zinc-600">
          Publication automatique (texte FR/EN + photos) via l&apos;API Graph, sur une Page que vous administrez.
        </p>
      </div>

      {!state && <p className="text-sm text-zinc-500">Chargement…</p>}

      {state && !state.configured && (
        <p className="rounded-lg bg-zinc-50 p-3 text-sm text-zinc-700">
          Facebook n&apos;est pas configuré : définissez <code>FACEBOOK_APP_ID</code> et <code>FACEBOOK_APP_SECRET</code>{" "}
          (voir README).
        </p>
      )}

      {state?.configured && !state.connected && (
        <a href={loginHref} className="btn-fb">
          Se connecter avec Facebook
        </a>
      )}

      {state?.connected && (
        <>
          <div className="flex items-center justify-between text-sm">
            <span>
              Connecté : <strong>{state.user?.name}</strong>
            </span>
            <button type="button" className="underline" onClick={logout}>
              Se déconnecter
            </button>
          </div>

          {state.pages.length === 0 ? (
            <p className="rounded-lg bg-zinc-50 p-3 text-sm">
              Aucune Page trouvée. Créez une Page Facebook ou accordez l&apos;accès à vos Pages lors de la connexion.
            </p>
          ) : (
            <label className="block">
              <span className="label">Page</span>
              <select className="input" value={pageId} onChange={(e) => setPageId(e.target.value)}>
                {state.pages.map((p) => (
                  <option key={p.id} value={p.id} disabled={!p.canPost}>
                    {p.name}
                    {p.canPost ? "" : " (droits insuffisants)"}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="block">
            <span className="label">Texte de la publication</span>
            <textarea className="input min-h-56 text-[13px]" value={message} onChange={(e) => setMessage(e.target.value)} />
          </label>

          <button type="button" className="btn-fb w-full" disabled={!pageId || publishing || !message.trim()} onClick={publish}>
            {publishing ? "Publication en cours…" : postUrl ? "Publier à nouveau" : "Publier sur la Page"}
          </button>
        </>
      )}

      {postUrl && (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          Publié.{" "}
          <a href={postUrl} target="_blank" rel="noreferrer" className="underline">
            Voir la publication ↗
          </a>
        </p>
      )}

      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
    </section>
  );
}
