const STYLES: Record<string, { label: string; className: string }> = {
  draft: { label: "Brouillon", className: "bg-zinc-100 text-zinc-700" },
  ready: { label: "Prête", className: "bg-emerald-100 text-emerald-800" },
  published: { label: "Publiée", className: "bg-blue-100 text-blue-800" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STYLES[status] ?? STYLES.draft;
  return <span className={`badge ${s.className}`}>{s.label}</span>;
}
