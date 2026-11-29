import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Annonces Marketplace",
  description: "Photos → description FR/EN par IA → publication Facebook",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-zinc-50 text-zinc-900">
        <header className="border-b border-zinc-200 bg-white">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
            <Link href="/" className="font-semibold tracking-tight">
              Annonces Marketplace
            </Link>
            <nav className="flex items-center gap-2">
              <Link href="/recherches" className="btn-secondary">
                Rechercher un article
              </Link>
              <Link href="/listings/new" className="btn-primary">
                + Nouvelle annonce
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">{children}</main>
      </body>
    </html>
  );
}
