"use client";

export function OpenAllButton({ urls }: { urls: string[] }) {
  return (
    <button
      type="button"
      className="btn-fb"
      onClick={() => {
        // Must run synchronously inside the click handler, or browsers block every window.
        for (const url of urls) window.open(url, "_blank", "noopener,noreferrer");
      }}
    >
      Ouvrir toutes ({urls.length}) ↗
    </button>
  );
}
