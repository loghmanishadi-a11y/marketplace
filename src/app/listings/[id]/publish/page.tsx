import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { categoryLabel, conditionLabel, formatPrice } from "@/lib/catalog";
import { bilingualDescription, englishBlock, facebookPostMessage, frenchBlock } from "@/lib/listing-text";
import { getListing } from "@/lib/listings";
import { FacebookPanel } from "./facebook-panel";
import { MarketplaceHelper } from "./marketplace-helper";

export default async function PublishPage(props: PageProps<"/listings/[id]/publish">) {
  await connection();
  const { id } = await props.params;
  const { fb_error } = await props.searchParams;
  const listing = await getListing(id);
  if (!listing) notFound();

  if (!listing.locationConfirmed) {
    return (
      <div className="card mx-auto max-w-xl space-y-3 text-center">
        <p>Cette annonce n&apos;est pas encore validée (emplacement non confirmé).</p>
        <Link href={`/listings/${listing.id}`} className="btn-primary">
          Vérifier l&apos;annonce
        </Link>
      </div>
    );
  }

  const priceLabel = listing.price == null ? "" : String(listing.price);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Publier</h1>
        <Link href={`/listings/${listing.id}`} className="btn-secondary">
          ← Modifier l&apos;annonce
        </Link>
      </div>

      <div className="card flex gap-4">
        {listing.photos[0] && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={listing.photos[0].url} alt="" className="h-24 w-24 shrink-0 rounded-lg object-cover" />
        )}
        <div className="min-w-0 text-sm">
          <p className="font-semibold">{listing.titleFr}</p>
          <p className="text-zinc-600">{listing.titleEn}</p>
          <p className="mt-1 text-zinc-500">
            {[
              formatPrice(listing.price, listing.currency),
              categoryLabel(listing.category),
              conditionLabel(listing.condition),
              listing.city,
              `${listing.photos.length} photo(s)`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
        <p className="font-semibold">Pourquoi deux options ?</p>
        <p className="mt-1">
          Facebook ne fournit <strong>aucune API publique</strong> pour créer une annonce Marketplace, et l&apos;API Graph
          ne permet plus de publier sur un <strong>profil personnel</strong>. L&apos;application peut donc publier
          automatiquement sur une <strong>Page Facebook</strong> que vous gérez ; pour Marketplace, elle prépare tout
          (textes, photos) et ouvre le formulaire Marketplace où vous collez les informations.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <MarketplaceHelper
          listingId={listing.id}
          photoCount={listing.photos.length}
          fields={[
            { label: "Titre (FR)", value: listing.titleFr },
            { label: "Title (EN)", value: listing.titleEn },
            { label: "Prix", value: priceLabel },
            { label: "Catégorie", value: `${categoryLabel(listing.category, "fr")} / ${categoryLabel(listing.category, "en")}` },
            { label: "État", value: `${conditionLabel(listing.condition, "fr")} / ${conditionLabel(listing.condition, "en")}` },
            { label: "Description (FR)", value: frenchBlock(listing), multiline: true },
            { label: "Description (EN)", value: englishBlock(listing), multiline: true },
            { label: "Description bilingue (FR + EN)", value: bilingualDescription(listing), multiline: true },
          ]}
        />
        <FacebookPanel
          listingId={listing.id}
          defaultMessage={facebookPostMessage(listing)}
          publishedPostId={listing.facebookPostId}
          initialError={typeof fb_error === "string" ? fb_error : null}
        />
      </div>
    </div>
  );
}
