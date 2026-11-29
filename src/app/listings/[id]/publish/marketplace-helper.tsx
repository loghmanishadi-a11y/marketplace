"use client";

import { CopyButton } from "@/components/copy-button";

const MARKETPLACE_CREATE_URL = "https://www.facebook.com/marketplace/create/item";

type CopyField = { label: string; value: string; multiline?: boolean };

export function MarketplaceHelper({
  listingId,
  photoCount,
  fields,
}: {
  listingId: string;
  photoCount: number;
  fields: CopyField[];
}) {
  return (
    <section className="card space-y-4">
      <div>
        <h2 className="font-semibold">Copier vers Facebook Marketplace</h2>
        <p className="mt-1 text-sm text-zinc-600">Publication manuelle assistée, sur votre profil personnel.</p>
      </div>

      <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-700">
        <li>Téléchargez les photos ({photoCount}) en ZIP et décompressez-les.</li>
        <li>Ouvrez le formulaire Marketplace « Article à vendre ».</li>
        <li>Ajoutez les photos, puis copiez-collez chaque champ ci-dessous.</li>
        <li>Indiquez l&apos;emplacement dans Marketplace et publiez.</li>
      </ol>

      <div className="flex flex-wrap gap-2">
        <a href={`/api/listings/${listingId}/photos-zip`} className="btn-secondary">
          Télécharger les photos (.zip)
        </a>
        <a href={MARKETPLACE_CREATE_URL} target="_blank" rel="noreferrer" className="btn-fb">
          Ouvrir Marketplace ↗
        </a>
      </div>

      <ul className="space-y-3">
        {fields.map((f) => (
          <li key={f.label}>
            <div className="mb-1 flex items-center justify-between">
              <span className="label mb-0">{f.label}</span>
              <CopyButton value={f.value} />
            </div>
            {f.multiline ? (
              <pre className="max-h-48 overflow-auto rounded-lg bg-zinc-50 p-3 text-xs whitespace-pre-wrap">{f.value}</pre>
            ) : (
              <p className="rounded-lg bg-zinc-50 px-3 py-2 text-sm">{f.value || "—"}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
