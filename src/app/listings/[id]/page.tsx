import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { StatusBadge } from "@/components/status-badge";
import { getListing } from "@/lib/listings";
import { uploadMode } from "@/lib/storage";
import { EditForm } from "./edit-form";

export default async function ListingPage(props: PageProps<"/listings/[id]">) {
  await connection();
  const { id } = await props.params;
  const { analysisError } = await props.searchParams;
  const listing = await getListing(id);
  if (!listing) notFound();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Vérifier l&apos;annonce</h1>
          <StatusBadge status={listing.status} />
        </div>
        {listing.status !== "draft" && (
          <Link href={`/listings/${listing.id}/publish`} className="btn-secondary">
            Aller à la publication →
          </Link>
        )}
      </div>

      {typeof analysisError === "string" && (
        <div className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          L&apos;analyse IA a échoué : {analysisError}. Remplissez les champs manuellement ou relancez l&apos;analyse.
        </div>
      )}

      <EditForm listing={JSON.parse(JSON.stringify(listing))} uploadMode={uploadMode()} />
    </div>
  );
}
