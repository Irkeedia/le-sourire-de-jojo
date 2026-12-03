# Le Sourire de Jojo — Site Web

Site vitrine Astro pour **Le Sourire de Jojo** (Céline Meunier Ben Neji), dame de compagnie à domicile au départ de **Corbarieu**, avec **Montauban** et le **Tarn-et-Garonne** autour. Le site annonce une **« ouverture prochaine »**.

Le site présente les services, les tarifs, les documents juridiques et une carte de visite digitale. Il contient aussi un espace privé pour les familles et un compteur de visites fait maison.

**Dépôt :** [github.com/Irkeedia/le-sourire-de-jojo](https://github.com/Irkeedia/le-sourire-de-jojo) (**public** : rien de confidentiel ici)
**En ligne :** [le-sourire-de-jojo.fr](https://le-sourire-de-jojo.fr) — chaque push sur `main` est déployé en production par Vercel.

L’indexation par Google est ouverte depuis le 2 décembre 2026 (`PUBLIC_ALLOW_INDEXING=true` sur Vercel). Sans cette variable, le site est en **noindex**.

---

## Sommaire

1. [État du projet](#état-du-projet)
2. [Règles de contenu à respecter](#règles-de-contenu-à-respecter)
3. [Stack](#stack)
4. [Installation](#installation)
5. [Variables d’environnement](#variables-denvironnement)
6. [Scripts](#scripts)
7. [Architecture](#architecture)
8. [Images](#images)
9. [Pages principales](#pages-principales)
10. [Fonctionnalités clés](#fonctionnalités-clés)
11. [Carte de visite digitale](#carte-de-visite-digitale)
12. [Visites et cookies](#visites-et-cookies)
13. [API contact](#api-contact)
14. [Contrat en ligne (désactivé)](#contrat-en-ligne-désactivé)
15. [Export Word des documents](#export-word-des-documents)
16. [Espace familles](#espace-familles)
17. [Sécurité, RGPD et indexation](#sécurité-rgpd-et-indexation)
18. [Build et déploiement](#build-et-déploiement)
19. [Documentation complémentaire](#documentation-complémentaire)

---

## État Du Projet

*Mis à jour le 3 décembre 2026.*

| Sujet | État |
| --- | --- |
| Site vitrine | En ligne sur `le-sourire-de-jojo.fr` (domaine chez OVHcloud, HTTPS par Vercel, fonctions à Francfort) |
| Google | Indexation ouverte le 2 décembre 2026, Search Console validée (la balise de `BaseLayout.astro` est **à garder**), sitemap envoyé. `/informations-legales` et `/carte` sont en noindex (coordonnées personnelles) |
| Carte de visite digitale | En ligne sur `/carte` depuis le 3 décembre. Groupe Facebook présent ; lien LinkedIn à recevoir |
| Visites | Compteur maison en ligne, filtre anti-robots depuis le 3 décembre. Chiffres affichés à partir du 4 décembre 2026 |
| Espace familles | Relié à PostgreSQL (Neon, Francfort). Essais en cours : **pas de vraie famille** avant l’avis de l’avocat et les sauvegardes |
| Formulaire de contact | **Coupé** (`CONTACT_FORM_ENABLED = false`) tant que l’envoi d’e-mail n’est pas branché : le téléphone le remplace |
| Contrat en ligne | **Désactivé** : `src/pages/_contrat.astro` n’est pas une route |
| Identité | SIRET 132 633 868 00014 (EI, APE 88.10A). Déclaration SAP **refusée** par la DDETS 82 : pas de numéro SAP. Médiateur : NotreAccord Consommation. RC Pro à souscrire |
| À faire | Mettre à jour CGV, consentement et RGPD après l’avocat ; choisir la sauvegarde de la base ; rebrancher le formulaire ; ajouter LinkedIn à la carte ; retirer les anciens supports de `public/presentation/` |

Les supports imprimés (cartes, flyer, carnet, logos HD et vectoriels) sont générés dans un dossier local `print/`, **non versionné**.

---

## Règles De Contenu À Respecter

Décisions prises avec Céline ; à garder en tête pour toute modification de texte.

- **Modèle** (depuis le refus SAP, décembre 2026) : à domicile, **emploi direct** — la famille est particulier employeur et déclare Céline par le **CESU** (17 € net / h congés payés inclus) ; pas de facture, pas de devis, pas de numéro SAP. Les **ateliers collectifs** (80 € la séance) sont vendus aux structures par la micro-entreprise : CGV, devis, bon de commande, facture (ces documents ne sont pas dans ce dépôt). Chiffres dans `src/lib/tarif.ts` (source : fiche de faits v6 du business plan).
- **Prix** : le coût total de l’heure (29,79 € ; 25,49 € à 80 ans et plus ou avec l’APA / la PCH) est affiché **en plus gros** que le coût après crédit d’impôt (14,89 € ; 12,74 €), marqué « sous conditions ». Seuil d’exonération : **80 ans** (pas 70). Contrat de travail écrit obligatoire **au-delà de 3 h par semaine** ou de 4 semaines consécutives. Ne pas promettre d’aide des caisses de retraite.
- **Publics** : **seniors autonomes**, personnes temporairement immobilisées, **parents solos** (garde ponctuelle d’enfants de plus de 3 ans, en journée hors week-end) ; pas de soins ni d’aide à la toilette. Structures (EHPAD, résidences, CCAS, associations) pour les ateliers.
- **En pause** (ne pas mentionner) : accompagnement PMR, fauteuil roulant, activités avec le chien (Lili, « visite duo »), post-opératoire, pack famille & aidants.
- **Nom** : « Céline Meunier Ben Neji ». **Zone** : Corbarieu en premier, Montauban en ville voisine.
- **Crédit d’impôt** : 50 % en emploi direct (art. 199 sexdecies du CGI), avance immédiate via Cesu+ ; les sorties n’y ouvrent droit que si l’accompagnement comprend aussi des heures au domicile. Le carnet de sourires est inclus, jamais vendu ; plus de livrets de souvenirs.
- **Déplacements** : 0,41 €/km (voiture de 6 CV) ; ateliers, 25 km autour de Corbarieu compris.
- **Espace familles** : toujours annoncé comme « bientôt » sur le site public. Pas de donnée de santé.
- **Photos de clients** : uniquement avec un accord écrit (droit à l’image). **Photos d’enfants : jamais sur l’internet public.**
- **Adresse personnelle** : uniquement dans les informations légales ; ne pas l’ajouter ailleurs.

---

## Stack

| Technologie | Rôle |
| --- | --- |
| **Astro 5** | Framework web et routing fichier |
| **SSR `output: "server"`** | Rendu serveur |
| **@astrojs/node** | Adaptateur Node standalone hors Vercel |
| **@astrojs/vercel** | Adaptateur Vercel lorsque `VERCEL=1` |
| **Tailwind CSS 3** | Design system et styles utilitaires |
| **Zod** | Validation des données du formulaire |
| **pg** | Espace familles et compteur de visites dans PostgreSQL, SQL simple sans service propre à Neon |
| **Nodemailer** | Envoi d’e-mails SMTP (pas encore configuré en production) |
| **sharp** | Images du site, photos et documents de l’espace familles |
| **docx** | Export Word des documents |

Alias import : `@/*` pointe vers `src/*`.

---

## Installation

```bash
git clone git@github.com:Irkeedia/le-sourire-de-jojo.git
cd le-sourire-de-jojo
npm install
cp env.example .env
npm run dev
```

Astro affiche ensuite l’URL locale, généralement `http://localhost:4321`.

Pour exposer le serveur sur le réseau local :

```bash
npm run dev -- --host
```

---

## Variables D’environnement

Les variables principales sont :

| Variable | Usage |
| --- | --- |
| `PUBLIC_SITE_URL` | URL canonique du site |
| `PUBLIC_ALLOW_INDEXING` | Active l’indexation si `true` ou `1` |
| `CONTACT_TO_EMAIL` | Destinataire des messages contact |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | Configuration SMTP |
| `DATABASE_URL` | Base PostgreSQL : espace familles et visites (adresse « pooled » de Neon) |
| `ADMIN_EMAIL` | E-mail du seul compte créé sans invitation (administratrice). **Volontairement absent en production** : les comptes y existent déjà |
| `AUDIENCE_SINCE` | Premier jour de visites affiché (tests seulement ; défaut dans `src/lib/audience.ts`) |
| `CONTACT_RATE_LIMIT`, `CONTACT_RATE_WINDOW_MS` | Limitation du débit contact |
| `HSTS_ENABLE`, `CSP_REPORT_ONLY`, `CSP_REPORT_URI` | Durcissement HTTP / CSP |
| `PUBLIC_GOOGLE_MAPS_EMBED_URL` | Iframe Google Maps personnalisée |
| `PUBLIC_GOOGLE_MAPS_API_KEY` | Alternative Maps Embed API |
| `PUBLIC_GOOGLE_MAPS_EMBED_QUERY`, `PUBLIC_GOOGLE_MAPS_EMBED_ZOOM` | Fallback carte sans URL personnalisée |

En production (Vercel) : `PUBLIC_SITE_URL`, `PUBLIC_ALLOW_INDEXING` et `DATABASE_URL`. Ne jamais committer `.env`.

Guide complet : [`docs/ENVIRONNEMENT.md`](docs/ENVIRONNEMENT.md).

---

## Scripts

| Commande | Description |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run build` | Build production dans `dist/` |
| `npm run preview` | Prévisualisation du build |
| `npm run start` | Démarrage Node après build |
| `npm run images` | Regénère les images du site depuis `assets-src/` |
| `npm run dev:familles` | Site + Postgres local (`.local-db/`) pour essayer l’espace familles |
| `npm run test:familles` | Test de bout en bout (espace familles, carte, visites, cookies) : 161 vérifications, 167 avec `PUBLIC_SITE_URL` (à lancer après `npm run build`) |
| `npm run db:setup` | Crée ou complète les tables (`db/schema.sql`), sans rien effacer |

---

## Architecture

```text
.
├── astro.config.mjs        # adaptateurs, redirections des anciennes pages
├── vercel.json             # en-têtes, région fra1 (Francfort)
├── assets-src/             # originaux des images (non mis en ligne)
├── db/schema.sql           # tables PostgreSQL
├── docs/
├── public/
├── scripts/                # images, base locale, tests
└── src/
    ├── components/         # dont espace/ et legal/
    ├── layouts/            # Base (site), Espace (familles), Auth, Slide
    ├── lib/                # règles métier, base, sécurité
    ├── pages/              # dont api/, compte/, imprimer/
    ├── scripts/            # scripts du navigateur
    ├── styles/
    └── middleware.ts
```

Fichiers transverses importants :

- `src/layouts/BaseLayout.astro` : layout du site public, SEO, données structurées, bandeau cookies, chatbot.
- `src/middleware.ts` : session, accès à `/compte`, limitation de débit, mesure des visites, en-têtes de sécurité.
- `src/lib/seo.ts` : coordonnées, plan du site (`SITEMAP_ROUTES`), données structurées.
- `src/lib/tarif.ts` : tous les chiffres affichés.
- `src/lib/contact-status.ts` : interrupteur du formulaire de contact.
- `src/lib/audience.ts` : visites et cookie ; `src/lib/carte.ts` : carte de visite digitale.

Présents mais plus utilisés par aucune page : `HomeHero`, `HomeAudienceCard`, `HomePhotoGallery`, `PartnersSection`, `SnapCarouselNav`, `CursorTracker`, `BrandBackdrop`, `FloralAccent`, `src/lib/esign.ts`, `src/lib/presentation-slides.ts`.

---

## Images

Les originaux en pleine résolution sont rangés dans `assets-src/` et **ne sont pas mis en ligne**. Les versions affichées sur le site (WebP redimensionnés, icônes, image de partage `og-image.jpg`) sont générées dans `public/` par :

```bash
npm run images
```

Pour ajouter ou remplacer une photo : déposer l’original dans `assets-src/images/`, ajouter une ligne dans `scripts/optimize-images.mjs`, lancer la commande, puis utiliser le fichier `.webp` produit dans le code.

---

## Pages Principales

| Route | Fichier | Rôle |
| --- | --- | --- |
| `/` | `src/pages/index.astro` | Accueil, services, missions, méthode |
| `/a-propos` | `src/pages/a-propos.astro` | Histoire, formation, partenaires |
| `/services` | `src/pages/services.astro` | Accompagnement et carnet de sourires |
| `/offres` | `src/pages/offres.astro` | Coût réel en CESU, simulateur, ateliers, aides |
| `/remunerer-celine` | `src/pages/remunerer-celine.astro` | Mode d’emploi des familles : CESU, contrat, avance immédiate |
| `/dame-de-compagnie-montauban` | `src/pages/dame-de-compagnie-montauban.astro` | Page locale pour Google |
| `/contact` | `src/pages/contact.astro` | Téléphone, carte Google au clic |
| `/informations-legales` | `src/pages/informations-legales.astro` | Mentions, RGPD, cookies, CGV, annulation, consentement (noindex) |
| `/consentement` | `src/pages/consentement.astro` | Consentement imprimable |
| `/imprimer/cgv`, `/imprimer/conditions-annulation` | `src/pages/imprimer/` | Versions imprimables et Word |
| `/carte`, `/carte.vcf` | `src/pages/carte.astro`, `carte.vcf.ts` | Carte de visite digitale et fiche contact (noindex) |
| `/compte/*` | `src/pages/compte/` | Espace familles (voir plus bas) |
| `/compte/visites` | `src/pages/compte/visites.astro` | Visites du site, administrateurs seulement |
| `/robots.txt`, `/sitemap.xml` | `src/pages/*.ts` | Pour les moteurs de recherche |
| `POST /api/contact` | `src/pages/api/contact.ts` | Formulaire de contact (coupé) |
| `POST /api/docx` | `src/pages/api/docx.ts` | Export Word |
| `POST /api/cookies`, `POST /api/visite` | `src/pages/api/` | Choix du cookie, page vue |

Anciennes adresses redirigées (`astro.config.mjs`) : `/carnet`, `/partenaires`, `/legal`, `/cgv`, `/conditions-annulation`, `/contrat`, `/plan-du-site`, `/presentation`.

---

## Fonctionnalités Clés

- En-tête responsive avec menu mobile plein écran.
- Chatbot « Jojo » sans IA extérieure : réponses écrites dans `src/lib/chat-knowledge.ts`, rien n’est envoyé à un service tiers.
- Simulateur de coût (52 semaines par an) sur `/offres`.
- Carte Google Maps chargée seulement au clic du visiteur.
- Bandeau cookies maison : refuser et accepter au même niveau, lien « Gérer mes cookies » en pied de page.
- Polices hébergées par le site (`src/styles/fonts.ts`, paquets Fontsource) : aucune requête vers Google Fonts.
- Images en WebP, générées depuis `assets-src/` (voir [Images](#images)).
- Documents juridiques imprimables (`LegalPrintChrome.astro`) et téléchargeables en Word.

---

## Carte De Visite Digitale

`/carte` : recto et verso qui se retournent, « Enregistrer le contact » (vCard 3.0), appel, SMS, e-mail, réseaux, partage et QR code. Page autonome : ni menu, ni bandeau cookies, ni chatbot.

- Réseaux : ajouter une ligne dans `SOCIAL_LINKS` (`src/lib/carte.ts`). Le bouton et la ligne de la fiche contact apparaissent seuls. N’y mettre que des adresses **données par Céline**.
- Le QR de la page mène à `/carte` ; celui des cartes et du flyer imprimés mène à l’accueil.

---

## Visites Et Cookies

Aucun outil extérieur. Tout est dans `src/lib/audience.ts`, deux niveaux :

1. **Pour tout le monde** : des totaux par jour (page, provenance) dans `visit_counts`, sans cookie ni adresse IP, gardés 25 mois. Le serveur inscrit la page et la provenance dans la page HTML ; `src/scripts/visite.ts` les renvoie à `POST /api/visite` **au premier vrai geste** (souris, doigt, molette, clavier). Les robots, qui ne touchent pas la page, ne sont donc pas comptés.
2. **Avec accord** : le cookie `sdcj_visite` (6 mois) compte les personnes différentes. La base n’en garde qu’une empreinte, 13 mois ; refuser efface tout.

Ne sont jamais comptés : les personnes connectées, les navigateurs qui demandent à ne pas être suivis (GPC, DNT), les robots déclarés, les navigateurs pilotés par un programme.

`COUNT_SINCE` (4 décembre 2026) masque les premiers jours, gonflés par des robots ; les lignes restent dans la base. Liens suivis : `?src=carte` et `?src=flyer`.

Toute évolution de la méthode doit être reportée dans la rubrique « Cookies & mesure des visites » de `MentionsContent.astro`.

---

## API Contact

Endpoint : `POST /api/contact`. **Formulaire coupé** (`src/lib/contact-status.ts`) : la page contact et le chatbot affichent le téléphone. Pour le rouvrir : configurer `CONTACT_TO_EMAIL` et `SMTP_*`, tester un envoi réel, puis passer `CONTACT_FORM_ENABLED` à `true` et corriger les mentions légales.

Comportement :

- corps JSON validé par Zod ;
- honeypot `website` contre les bots ;
- limite de taille du body ;
- rate limiting par IP côté middleware ;
- rien n’est gardé en base : le message part par e-mail uniquement ;
- sans `CONTACT_TO_EMAIL` et SMTP, l’API répond 503 et donne le téléphone : jamais de « bien envoyé » à tort.

Le message contient notamment les confirmations juridiques : capacité à contracter et protocole d’urgence.

---

## Contrat En Ligne (Désactivé)

L’ancienne page de contrat d’ateliers avec double signature tactile est gardée dans `src/pages/_contrat.astro`. Le tiret bas la retire des routes ; `/contrat` redirige vers les informations légales. La signature y est **simple** (image dans le document), pas une signature électronique qualifiée. À ne rouvrir qu’après relecture juridique.

---

## Export Word Des Documents

Chaque document juridique peut être téléchargé en **`.docx` réellement modifiable** (Word, LibreOffice, Google Docs), en plus de l’impression / PDF :

| Page | Fichier généré |
| --- | --- |
| `/imprimer/cgv` | `CGV-Le-Sourire-de-Jojo.docx` |
| `/imprimer/conditions-annulation` | `Conditions-annulation-Le-Sourire-de-Jojo.docx` |
| `/consentement` | `Consentement-Le-Sourire-de-Jojo.docx` |

Fonctionnement :

1. `src/components/WordExportButton.astro` lit le document **tel qu’il est affiché** (titres, paragraphes, gras, signatures PNG) et le réduit à une liste de blocs simples ;
2. `POST /api/docx` (`src/pages/api/docx.ts`) valide ces blocs avec Zod puis appelle `buildDocx()` ;
3. `src/lib/docx-document.ts` construit un document Word natif via la librairie [`docx`](https://docx.js.org/) : page A4, marges 20 mm, styles calqués sur les documents du site, pied de page numéroté.

Conséquences pratiques :

- aucun contenu n’est dupliqué : le `.docx` suit automatiquement toute modification du texte des pages ;
- le bouton est branché via la prop `docx` de `LegalPrintChrome.astro`, donc un nouveau document imprimable l’obtient en une ligne ;
- limite anti-abus : `DOCX_RATE_LIMIT` / `DOCX_RATE_WINDOW_MS` (middleware), corps limité à 4 Mo.

---

## Espace Familles

Espace privé où Céline publie ses comptes-rendus de visite (mot, photos, pages du carnet de sourires numérisées) et où les proches suivent les nouvelles, même de loin.

**Fonctionnement**

- **Un dossier par personne accompagnée** (ex. « Monsieur Robert »), créé par Céline depuis `/compte`. Son accueil liste les dossiers en cartes (messages non lus, prochaine visite, dernière visite racontée), avec un raccourci **« Publier une visite »**.
- **Interface « application »** (`src/layouts/EspaceLayout.astro`) : menu latéral sur ordinateur (initiales, « Bonjour … », rubriques, retour au site, déconnexion) ; sur mobile, barre du haut compacte et barre d’onglets en bas avec un panneau « Plus ». L’en-tête du site public n’apparaît pas dans l’espace connecté.
- **Tableau de bord du dossier** (`/compte/dossier/[id]`) : carte d’accueil (« Bonjour Paul ☀️ », bouton « Lire la dernière visite » ou, pour Céline, « Publier une visite »), quatre statistiques (visites du mois, messages non lus, prochaine visite, photos), puis les cartes « Dernières visites », « Prochaines visites » (pastilles Aujourd’hui / Demain / À venir), aperçu de l’album, « Rythme des visites » (visites racontées par mois sur 6 mois), « Derniers messages » et « Un sourire du jour ». L’illustration est maison : le logo en médaillon couronné des fleurs aquarelle du site.
- **Cloche des nouveautés** : visites racontées, messages, documents et rendez-vous ajoutés depuis la dernière ouverture de la cloche (par personne et par dossier).
- **Rubriques** : Carnet de sourires (une page par visite, précédente / suivante), Messagerie (pastille « non lu », visible par Céline et tous les proches du dossier), Photos (visionneuse plein écran), Agenda (heure de Paris), Documents (PDF ou images, 4 Mo max, pas de données de santé), Proches (Céline invite, retire, ou crée un lien de mot de passe), Mon compte (changement de mot de passe).
- **Connexion** (`src/layouts/AuthLayout.astro`) : grande carte arrondie, champs avec icônes, bouton « œil », pas de connexion par Google, Apple ou Facebook. **Mot de passe oublié** : lien à usage unique valable 1 h, jeton stocké haché, réponse identique que le compte existe ou non. L’e-mail part si le SMTP est configuré ; sinon la page invite à contacter Céline, qui peut créer le lien depuis la rubrique Proches. Une réinitialisation ferme toutes les sessions du compte.
- **Invitations** : depuis un dossier, Céline crée un lien pour chaque proche (usage unique, valable 14 jours) et l’envoie par SMS, WhatsApp ou e-mail. Les invitations en attente sont visibles et annulables. Il n’y a **pas d’inscription libre** : seul l’e-mail `ADMIN_EMAIL`, quand la variable existe, peut créer un compte sans invitation. Un proche qui a déjà un compte et reçoit un nouveau lien est simplement rattaché au nouveau dossier.
- **Réglages du dossier** : Céline peut renommer un dossier ou l’effacer. Effacer supprime tout son contenu, et les comptes des proches qui n’ont plus aucun dossier.
- **Cloisonnement** : un proche ne voit que les dossiers auxquels il est rattaché. Chaque page (`loadDossierPage`) et chaque API (`guard`) vérifie l’accès ; un dossier inaccessible répond « introuvable » sans révéler son existence. Les écritures venant d’un autre site sont refusées.
- **Photos et documents** : photos réduites dans le navigateur (1600 px, une par une pour rester sous la limite de 4,5 Mo de Vercel) puis ré-encodées en WebP ; documents images ré-encodés en JPEG ; les **métadonnées sont effacées** (position GPS, modèle du téléphone). Les PDF sont vérifiés (signature `%PDF-`). Tout est stocké dans Postgres (table `files`), servi aux seuls membres du dossier, avec un cache privé.
- Code : `src/lib/family-space.ts` (règles d’accès, garde des API), `src/lib/dossier-data.ts` (messagerie, agenda, documents, album, tableau de bord, notifications), `src/lib/password-reset.ts`, `src/lib/dossier-page.ts`, `src/layouts/EspaceLayout.astro`, `src/layouts/AuthLayout.astro`, `src/components/espace/`, `db/schema.sql`, `src/pages/compte/`, `src/pages/api/`.
- Test : `npm run build && npm run test:familles` (161 vérifications, 167 avec `PUBLIC_SITE_URL` : cloisonnement de chaque rubrique et de la cloche, mot de passe oublié et liens de réinitialisation, heure de Paris, absence de script intégré sans nonce dans les 15 pages).

**Essayer en local**

```bash
npm run dev:familles
```

Puis créer le compte de Céline sur `/compte/inscription` avec l’e-mail `celine@test.local`. Les données de test restent dans `.local-db/` (ignoré par Git). Pour faire tourner deux copies du projet en même temps, donner un autre port de base : `DEV_DB_PORT=5447 npm run dev:familles -- --port 4331`.

**En production**

- Base PostgreSQL sur le compte Neon de Céline, région Francfort, **hors intégration Vercel** (le site reste transférable). `DATABASE_URL` est réglée sur Vercel (variable sensible) ; `ADMIN_EMAIL` est volontairement absente.
- Nouvelle installation : `DATABASE_URL="…" npm run db:setup`, puis `DATABASE_URL` sur Vercel. Pour le tout premier compte administrateur, ajouter `ADMIN_EMAIL`, créer le compte sur `/compte/inscription`, puis retirer la variable.
- Les liens d’invitation et de mot de passe utilisent `PUBLIC_SITE_URL` (lue au build).
- L’administration informatique peut avoir accès aux données pour l’assistance : c’est écrit dans les mentions légales. Ne pas lire le contenu des familles sans nécessité.

L’offre gratuite de Neon ne garde que 6 h d’historique : **choisir une sauvegarde (offre payante ou copie automatique) avant la première vraie famille**.

**Côté juridique** : l’avocat relit les textes (CGV, RGPD, consentement, droit à l’image). Aucune photo sans **accord écrit** ; photos d’enfants réservées à l’usage privé.

---

## Sécurité, RGPD Et Indexation

Sécurité :

- headers configurés dans `src/lib/security-headers.ts` ;
- CSP configurable en mode report-only ;
- rate limiting sur le formulaire, la connexion, l’export Word, les cookies et les visites ;
- pas de copie des messages en base ;
- **aucun script intégré sans nonce** : `vite.build.assetsInlineLimit: 0` (dans `astro.config.mjs`) force Astro à servir scripts et polices en fichiers séparés, autorisés par la CSP. Sans ce réglage, le formulaire de contact était bloqué en production.

RGPD :

- finalités, bases légales, durées, destinataires, cookies et droits détaillés sur `/informations-legales#mentions` ;
- documentation dédiée : [`docs/RGPD.md`](docs/RGPD.md).

Indexation :

- sans `PUBLIC_ALLOW_INDEXING=true` ou `1`, le site envoie `noindex, nofollow` ;
- `robots.txt` bloque tout par défaut ;
- le JSON-LD LocalBusiness n’est injecté que si l’indexation est autorisée ;
- `/informations-legales` et `/carte` sont en noindex et absentes du sitemap ; ne pas les bloquer dans `robots.txt`, sinon Google ne verrait plus le noindex.

---

## Build Et Déploiement

Build :

```bash
npm run build
```

Démarrage Node après build :

```bash
npm run start
```

Sur Vercel, l’adaptateur Vercel est sélectionné automatiquement par la variable `VERCEL=1`. Un push sur `main` met le site en production ; une autre branche crée seulement un aperçu.

Avant de pousser, vérifier en mode production (CSP active) : `npm run build && npm run start`, puis `npm run test:familles` et la console du navigateur. Le serveur de dev n’applique pas la CSP.

Guide complet : [`docs/DEPLOIEMENT.md`](docs/DEPLOIEMENT.md).

---

## Documentation Complémentaire

| Document | Contenu |
| --- | --- |
| [`docs/ENVIRONNEMENT.md`](docs/ENVIRONNEMENT.md) | Variables d’environnement |
| [`docs/SECURITE.md`](docs/SECURITE.md) | CSP, en-têtes, limitation de débit, espace familles |
| [`docs/DEPLOIEMENT.md`](docs/DEPLOIEMENT.md) | Mise en production |
| [`docs/RGPD.md`](docs/RGPD.md) | Données personnelles |
| [`SECURITY.md`](SECURITY.md) | Signalement de vulnérabilités |

---

## Licence

Projet privé — droits réservés aux ayants droit.
