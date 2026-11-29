import Link from "next/link";
import { connection } from "next/server";
import { categoryLabel, formatPrice } from "@/lib/catalog";
import { listListings } from "@/lib/listings";
import { StatusBadge } from "@/components/status-badge";

export default async function Home() {
  await connection();

  let rows: Awaited<ReturnType<typeof listListings>> = [];
  let dbError: string | null = null;
  try {
    rows = await listListings();
  } catch (error) {
    dbError = error instanceof Error ? error.message : String(error);
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Mes annonces</h1>

      {dbError && (
        <div className="card border-red-200 bg-red-50 text-sm text-red-800">
          Base de données indisponible : {dbError}
          <br />
          Vérifiez <code>DATABASE_URL</code> et lancez <code>npm run db:migrate</code>.
        </div>
      )}

      {!dbError && rows.length === 0 && (
        <div className="card text-center text-zinc-600">
          <p>Aucune annonce pour l&apos;instant.</p>
          <Link href="/listings/new" className="btn-primary mt-4">
            Téléverser des photos
          </Link>
        </div>
      )}

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((l) => (
          <li key={l.id} className="card flex flex-col gap-3 p-0">
            <Link href={`/listings/${l.id}`} className="block">
              {l.photos[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={l.photos[0].url} alt="" className="aspect-[4/3] w-full rounded-t-xl object-cover" />
              ) : (
                <div className="aspect-[4/3] w-full rounded-t-xl bg-zinc-100" />
              )}
            </Link>
            <div className="flex flex-1 flex-col gap-1 px-4 pb-4">
              <div className="flex items-center justify-between gap-2">
                <StatusBadge status={l.status} />
                <span className="text-sm font-semibold">{formatPrice(l.price, l.currency)}</span>
              </div>
              <Link href={`/listings/${l.id}`} className="font-medium hover:underline">
                {l.titleFr || "Sans titre"}
              </Link>
              <p className="text-xs text-zinc-500">
                {[categoryLabel(l.category), l.city].filter(Boolean).join(" · ")}
              </p>
              <div className="mt-auto flex gap-2 pt-2">
                <Link href={`/listings/${l.id}`} className="btn-secondary flex-1 py-1.5">
                  Modifier
                </Link>
                {l.status !== "draft" && (
                  <Link href={`/listings/${l.id}/publish`} className="btn-primary flex-1 py-1.5">
                    Publier
                  </Link>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
