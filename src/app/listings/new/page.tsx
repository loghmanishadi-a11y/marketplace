import { connection } from "next/server";
import { blobEnabled } from "@/lib/storage";
import { PhotoUploader } from "./photo-uploader";

export default async function NewListingPage() {
  await connection();
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Nouvelle annonce</h1>
        <p className="mt-1 text-sm text-zinc-600">
          Ajoutez les photos d&apos;un seul produit. L&apos;IA propose ensuite un titre, une catégorie, un état, un prix
          indicatif et une description minimaliste en français et en anglais, que vous validez à l&apos;étape suivante.
        </p>
      </div>
      <PhotoUploader useBlob={blobEnabled()} />
    </div>
  );
}
