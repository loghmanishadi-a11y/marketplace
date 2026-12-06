# Annonces Marketplace

Application Next.js (App Router, TypeScript) pour préparer des annonces de seconde main :

1. **Téléversement des photos** du produit (stockées dans **Vercel Blob**).
2. **Analyse IA vision** (Google Gemini — gratuit — ou OpenAI) : description **minimaliste en français et en anglais** (le produit,
   ses attributs clés et ses dimensions, sans texte marketing), plus titre, catégorie, état et prix indicatif.
3. **Écran de vérification** : vous corrigez les deux descriptions, le prix, la catégorie, l'état, les attributs, et vous
   **confirmez l'emplacement** (adresse, ville, code postal, position GPS facultative). L'annonce est enregistrée dans
   **Postgres** (Neon / Vercel Postgres via Drizzle ORM).
4. **Publication** :
   - **(a)** connexion Facebook + publication automatique (texte FR/EN + photos) sur une **Page Facebook** que vous gérez,
     via l'API Graph ;
   - **(b)** assistant **« Copier vers Marketplace »** : boutons copier pour chaque champ (FR, EN, bilingue), ZIP des
     photos, et ouverture de `facebook.com/marketplace/create/item`.
5. **Rechercher un article** (`/recherches`) : vous enregistrez les articles recherchés (mot-clé, prix min/max, ville et
   rayon facultatifs) ; un clic sur une recherche ouvre directement la recherche Facebook Marketplace correspondante,
   avec un lien par ville principale du Québec.

## Rechercher un article

Facebook n'offre **aucune API publique de recherche Marketplace**, et le scraping (surtout depuis Vercel) est bloqué et
contraire aux conditions d'utilisation : l'application **ne récupère ni ne stocke aucun résultat**. Seules les
recherches sont enregistrées (table `saved_searches`). Pour chaque recherche, elle construit des URL de la forme :

```
https://www.facebook.com/marketplace/<ville>/search?query=<mot-clé>&minPrice=<min>&maxPrice=<max>&radius=<km>
```

Un clic sur une recherche de la liste ouvre directement la recherche Facebook Marketplace dans un nouvel onglet, dans
**votre session Facebook** (soyez connecté dans le navigateur). « Ouvrir sur Facebook » ouvre un onglet par recherche
cochée (autorisez les pop-up pour le site si un seul s'ouvre).

- Avec une ville, le clic ouvre la recherche dans cette ville. Sans ville, il ouvre la recherche autour de votre
  position Marketplace, et un lien par ville configurée est affiché sous la recherche.
- Villes par défaut : Montréal (`montreal`), Québec (`quebec`), Laval, Gatineau, Longueuil, Sherbrooke, Trois-Rivières
  (`troisrivieres`), Saguenay, Lévis (`levis`). Les slugs suivent la convention Facebook (minuscules, sans accents,
  espaces ni tirets). Facebook redirige toute visite non connectée vers la page de connexion : les slugs ne peuvent pas
  être validés automatiquement. Si une ville ne fonctionne pas, ouvrez Marketplace connecté, choisissez la ville dans
  le filtre d'emplacement et copiez le segment après `/marketplace/` de l'URL (slug ou identifiant numérique).
- Liste configurable avec `MARKETPLACE_CITIES` (`Nom=slug,Nom=slug,…`). Modifier la liste ne touche pas aux recherches
  déjà enregistrées, mais une recherche liée à une ville retirée affichera le slug brut.

## Limite Facebook Marketplace (à lire)

- **Il n'existe aucune API publique pour créer une annonce Facebook Marketplace.** Les API Marketplace de Meta sont
  réservées à des partenaires commerciaux (catalogues de concessionnaires auto, immobilier, boutiques Commerce), pas aux
  particuliers. Aucune application tierce ne peut publier une annonce Marketplace à votre place.
- **L'API Graph ne peut pas publier sur un profil personnel** (la permission `publish_actions` a été retirée en 2018).
  Elle peut seulement publier sur une **Page** dont vous êtes administrateur ou éditeur.
- L'application propose donc : la publication automatique sur une **Page**, et pour Marketplace une **publication
  manuelle assistée** (copier-coller + ZIP des photos + lien direct vers le formulaire). Automatiser le formulaire
  Marketplace (robot, extension qui remplit la page) violerait les conditions d'utilisation de Facebook et n'est pas
  implémenté.

## Stack

| Élément | Choix |
| --- | --- |
| Framework | Next.js 16 (App Router, Route Handlers, `proxy.ts`), React 19, Tailwind CSS 4 |
| Base de données | Postgres (Neon / Vercel Postgres) via Drizzle ORM + driver `postgres` |
| Fichiers | Vercel Blob (téléversement direct navigateur → Blob, sans limite de 4,5 Mo des fonctions) |
| IA | SDK `openai`, Chat Completions + vision + sortie JSON stricte (`json_schema`), vers OpenAI ou l'endpoint compatible OpenAI de Gemini |
| Facebook | OAuth « Facebook Login » + API Graph (`/me/accounts`, `/{page}/photos`, `/{page}/feed`) |

## Démarrage local

Prérequis : Node.js ≥ 20.9 et une base Postgres (une base Neon gratuite ou un Postgres local).

```bash
npm install
cp .env.example .env.local      # puis remplissez les valeurs
npm run db:migrate              # crée les tables listings et saved_searches
npm run dev                     # http://localhost:3000
```

Sans `BLOB_READ_WRITE_TOKEN`, les photos sont enregistrées dans `.uploads/` (mode développement uniquement).
Sans clé d'IA, mettez `AI_MOCK=1` pour obtenir une analyse fictive et tester le parcours complet.

Postgres local rapide (Docker) :

```bash
docker run -d --name pg -e POSTGRES_PASSWORD=app -e POSTGRES_USER=app -e POSTGRES_DB=marketplace -p 5432:5432 postgres:16
# DATABASE_URL=postgres://app:app@localhost:5432/marketplace
```

Scripts utiles : `npm run build`, `npm run start`, `npm run lint`, `npm run typecheck`, `npm run db:generate`
(après modification de `src/db/schema.ts`), `npm run db:migrate`, `npm run db:studio`.

## Variables d'environnement

| Variable | Obligatoire | Rôle |
| --- | --- | --- |
| `DATABASE_URL` | oui | Chaîne Postgres (poolée). `POSTGRES_URL` est aussi acceptée. |
| `DATABASE_URL_UNPOOLED` | recommandé | Connexion directe pour les migrations (fournie par l'intégration Neon). |
| `BLOB_READ_WRITE_TOKEN` | oui en prod | Jeton Vercel Blob (défini automatiquement en connectant un Blob store). |
| `GEMINI_API_KEY` | une des deux clés (sauf `AI_MOCK=1`) | Clé Google Gemini **gratuite** : [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Utilisée si `OPENAI_API_KEY` est absente. `GOOGLE_API_KEY` est aussi acceptée. |
| `GEMINI_MODEL` | non | Défaut `gemini-3.5-flash-lite` (palier gratuit). |
| `OPENAI_API_KEY` | une des deux clés (sauf `AI_MOCK=1`) | Clé API OpenAI (payante). Prioritaire si les deux clés sont définies. |
| `OPENAI_MODEL` | non | Modèle vision, défaut `gpt-4o-mini`. |
| `OPENAI_BASE_URL` | non | Pour un fournisseur compatible OpenAI. |
| `AI_MOCK` | non | `1` = analyse fictive, pour les tests. |
| `FACEBOOK_APP_ID` / `FACEBOOK_APP_SECRET` | pour (a) | Identifiants de l'app Meta. |
| `FACEBOOK_GRAPH_VERSION` | non | Défaut `v23.0`. |
| `APP_URL` | recommandé en prod | URL publique (ex. `https://votre-app.vercel.app`), utilisée pour l'URI de redirection OAuth. |
| `SESSION_SECRET` | pour (a) | ≥ 32 caractères ; chiffre (AES-256-GCM) le cookie contenant le jeton Facebook. `openssl rand -base64 32` |
| `APP_PASSWORD` | fortement recommandé en prod | Protège toute l'app par HTTP Basic (n'importe quel identifiant + ce mot de passe). L'app n'a pas de comptes utilisateurs : sans ce mot de passe, quiconque connaît l'URL peut voir et modifier les annonces. |
| `DEFAULT_CURRENCY` | non | Défaut `CAD`. |
| `MARKETPLACE_CITIES` | non | Villes de « Rechercher un article », `Nom=slug` séparés par des virgules. Défaut : 9 principales villes du Québec. |

## Déploiement sur Vercel

1. **Créer un dépôt GitHub** et y pousser ce dossier :
   ```bash
   git init && git add -A && git commit -m "Initial commit"
   git remote add origin git@github.com:<vous>/marketplace-app.git
   git push -u origin main
   ```
2. **Créer le projet Vercel** : vercel.com → *Add New… → Project* → importer le dépôt (framework détecté : Next.js).
3. **Base de données** : onglet *Storage* du projet → *Create Database* → **Neon (Postgres)** → connecter au projet.
   `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `POSTGRES_URL`… sont ajoutées automatiquement.
4. **Blob** : *Storage* → *Create* → **Blob** → connecter au projet (ajoute `BLOB_READ_WRITE_TOKEN`). Le store doit
   autoriser l'accès **public** (les photos sont lues par OpenAI et Facebook via leur URL ; Gemini les reçoit en base64), et être connecté à
   l'environnement **Production** (et Preview si besoin). Un préfixe personnalisé (`<PRÉFIXE>_READ_WRITE_TOKEN`) est
   détecté automatiquement, de même qu'un store exposant seulement `BLOB_STORE_ID` (authentification OIDC Vercel).
5. **Variables** : *Settings → Environment Variables* : `GEMINI_API_KEY` (ou `OPENAI_API_KEY`), `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`,
   `SESSION_SECRET`, `APP_URL`, `APP_PASSWORD`.
6. **Migrations** : automatiques. `npm run build` exécute d'abord `scripts/migrate.mjs`, qui applique les migrations
   de `drizzle/` via `DATABASE_URL_UNPOOLED` (à défaut `DATABASE_URL`). Sans URL de base, l'étape est ignorée et le
   build continue ; une base configurée mais injoignable fait échouer le build. `SKIP_DB_MIGRATIONS=1` désactive l'étape.
7. **Déployer** (*Deployments → Redeploy*, ou tout simplement un `git push`).
8. **Vérifier** : ouvrir `/api/health`, qui indique quels services ce déploiement voit (base, table `listings`, Blob et
   nom de la variable utilisée, fournisseur et modèle d'IA, Facebook, `SESSION_SECRET`), sans jamais afficher de valeur secrète.

L'analyse IA et la publication Facebook peuvent prendre plusieurs secondes : ces routes déclarent `maxDuration = 60`.

## Créer l'app Facebook (pour la publication sur une Page)

1. Avoir (ou créer) une **Page Facebook** dont vous êtes administrateur.
2. [developers.facebook.com](https://developers.facebook.com/apps) → *Create App* → cas d'usage
   **« Gérer tout ce qui concerne votre Page »** (ou type *Business*). Notez l'**App ID** et l'**App Secret**
   (*App settings → Basic*).
3. Ajouter le produit **Facebook Login** → *Settings* → *Valid OAuth Redirect URIs* :
   - `https://votre-app.vercel.app/api/facebook/callback`
   - `http://localhost:3000/api/facebook/callback` (développement ; localhost est accepté en mode développement)
4. *App settings → Basic* : renseigner *App Domains* (`votre-app.vercel.app`), une URL de politique de
   confidentialité et une catégorie.
5. Permissions demandées par l'app : `pages_show_list`, `pages_manage_posts`, `pages_read_engagement`.
   - **En mode Développement**, elles fonctionnent sans examen pour les comptes ayant un rôle dans l'app
     (administrateur, développeur, testeur). C'est suffisant pour un usage personnel.
   - Pour d'autres utilisateurs, passer l'app en mode **Live** après l'**App Review** de ces permissions (et la
     vérification d'entreprise si Meta la demande).
6. Dans l'app : *Publier* → **Se connecter avec Facebook** → autoriser l'accès à la Page → choisir la Page → **Publier
   sur la Page**. Les photos sont envoyées comme photos non publiées, puis rattachées à une seule publication.

Le jeton utilisateur longue durée (~60 jours) est conservé uniquement dans un cookie `httpOnly` chiffré, jamais en base.

## Structure

```
src/
  app/
    page.tsx                         liste des annonces
    listings/new/                    téléversement + lancement de l'analyse
    listings/[id]/                   écran de vérification / modification
    listings/[id]/publish/           Page Facebook + assistant Marketplace
    recherches/                      articles recherchés + liens de recherche Marketplace
    api/blob/upload                  jetons de téléversement Vercel Blob
    api/upload-local, api/uploads    stockage local (dev sans Blob)
    api/health                       diagnostic de configuration (sans secrets)
    api/listings[/id][/analyze|/facebook|/photos-zip]
    api/searches[/id]                CRUD des recherches enregistrées
    api/facebook/{login,callback,logout,pages}
  db/schema.ts                       schéma Drizzle (tables listings, saved_searches)
  lib/marketplace-search.ts          villes + construction des URL de recherche Marketplace
  lib/ai.ts                          prompt + schéma JSON de l'analyse vision
  lib/facebook.ts                    OAuth + API Graph
  lib/listing-text.ts                composition des textes FR/EN
  proxy.ts                           protection facultative par mot de passe
drizzle/                             migrations SQL
```
