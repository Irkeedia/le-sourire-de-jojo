# Variables d’environnement

Copier `env.example` vers `.env` à la racine du projet (non versionné).

## Site

| Variable | Obligatoire | Description |
|----------|-------------|-------------|
| `PUBLIC_SITE_URL` | Fortement conseillé | URL canonique du site (`https://le-sourire-de-jojo.fr` en production). Utilisée pour le SEO, les liens d’invitation, les liens de mot de passe et la carte digitale. **Lue au build** : reconstruire après un changement. |
| `PUBLIC_ALLOW_INDEXING` | Non | Si **`true`** ou **`1`** : le site est **indexable** (pas de `noindex`, `robots.txt` autorise le crawl, JSON-LD présent). Dans tout autre cas (variable absente ou autre valeur) : **`noindex, nofollow`** (meta + en-tête `X-Robots-Tag`), **`robots.txt`** en `Disallow: /`, JSON-LD désactivé — utile avant la mise en ligne publique. |

## Google Maps (carte intégrée)

La carte ne se charge qu’au clic du visiteur sur « Afficher la carte » (`src/components/GoogleMapEmbed.astro`) : aucun cookie Google n’est déposé sans ce clic. Le bandeau du site ne concerne que le cookie de visite maison.

La carte est **toujours affichée dans une iframe** sur le site (pas de simple lien de redirection).

| Variable | Obligatoire | Description |
|----------|-------------|-------------|
| `PUBLIC_GOOGLE_MAPS_EMBED_URL` | Non | URL complète du `src` de l’iframe, telle que fournie par Google Maps (**Partager** → **Intégrer une carte**). Si défini, **prioritaire** sur la clé API et sur l’embed sans clé. |
| `PUBLIC_GOOGLE_MAPS_API_KEY` | Non | Clé API **publique** + **Maps Embed API** sur Google Cloud : utilise `embed/v1/place` avec `PUBLIC_GOOGLE_MAPS_EMBED_QUERY` et zoom. |
| `PUBLIC_GOOGLE_MAPS_EMBED_QUERY` | Non | Lieu recherché si pas d’URL personnalisée : utilisé avec la clé API ou avec l’embed « classique » `output=embed` (sans clé). |
| `PUBLIC_GOOGLE_MAPS_EMBED_ZOOM` | Non | Zoom **1** à **20** (défaut **9**) — ignoré si seule `PUBLIC_GOOGLE_MAPS_EMBED_URL` est définie (carte déjà figée dans l’URL). |

## Contact & e-mail

**Non configuré en production.** Le formulaire est coupé par `CONTACT_FORM_ENABLED` (`src/lib/contact-status.ts`). Sans SMTP, les e-mails de mot de passe oublié ne partent pas non plus : Céline crée le lien depuis la rubrique Proches.

| Variable | Obligatoire | Description |
|----------|-------------|-------------|
| `PUBLIC_CONTACT_EMAIL` | Non | E-mail public dans les données structurées. |
| `CONTACT_TO_EMAIL` | Oui (envoi mail) | Destinataire des messages du formulaire. |
| `SMTP_HOST` | Oui | Serveur SMTP. |
| `SMTP_PORT` | Non | Défaut souvent `587`. |
| `SMTP_SECURE` | Non | `true` pour TLS direct (ex. port 465), selon fournisseur. |
| `SMTP_USER` | Oui | Identifiant SMTP. |
| `SMTP_PASS` | Oui | Mot de passe ou clé d’application. |

## Base de données

| Variable | Obligatoire | Description |
|----------|-------------|-------------|
| `DATABASE_URL` | Non | Espace familles et visites (PostgreSQL ; Neon en production, adresse « pooled »). Sans elle : espace fermé, rien n’est compté, l’accord au cookie est refusé. Lue au démarrage, donc jamais inscrite dans le code compilé si elle n’existe qu’à l’exécution. |
| `DEV_DB_PORT` | Non | Port du Postgres local de `npm run dev:familles` (défaut `5437`). |
| `AUDIENCE_SINCE` | Non | Premier jour de visites affiché (`AAAA-MM-JJ`). Réservé aux tests. |

## Comptes utilisateurs (espace famille)

| Variable | Défaut | Description |
|----------|--------|-------------|
| `ADMIN_EMAIL` | vide | Seul e-mail pouvant créer un compte sans invitation, avec le rôle administratrice. **Volontairement absent en production** : à ajouter seulement pour créer un premier compte, puis à retirer. Les proches s’inscrivent uniquement via un lien d’invitation. |
| `SESSION_TTL_DAYS` | `30` | Durée de la session (cookie) en jours. |
| `AUTH_RATE_LIMIT` | `8` | Tentatives max login/inscription par IP par fenêtre. |
| `AUTH_RATE_WINDOW_MS` | `900000` | Fenêtre anti-abus auth (15 min). |

## Sécurité

| Variable | Défaut | Description |
|----------|--------|-------------|
| `HSTS_ENABLE` | automatique | Actif en production derrière HTTPS (`X-Forwarded-Proto: https`). `false` pour le couper, `true` pour le forcer. |
| `CSP_REPORT_ONLY` | `false` | `true` : CSP en mode rapport uniquement (tests). |
| `CSP_REPORT_URI` | vide | Endpoint de collecte des rapports CSP (optionnel). |
| `CONTACT_RATE_LIMIT` | `12` | Nombre max de POST `/api/contact` par IP par fenêtre. |
| `CONTACT_RATE_WINDOW_MS` | `900000` | Fenêtre en millisecondes (900000 = 15 minutes). |
| `DOCX_RATE_LIMIT`, `DOCX_RATE_WINDOW_MS` | `30`, `900000` | Export Word, par IP. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | vide | Limitation de débit partagée entre instances. Sans elles : mémoire de chaque instance. |

Les limites de `/api/cookies` (30 par 15 min) et `/api/visite` (60 par 15 min) sont fixées dans `src/middleware.ts`.

## Production (Vercel)

Réglées : `PUBLIC_SITE_URL`, `PUBLIC_ALLOW_INDEXING=true`, `DATABASE_URL`. Absentes volontairement : `ADMIN_EMAIL`, `CONTACT_TO_EMAIL`, `SMTP_*`.

## Rappels

- Ne jamais committer `.env`.
- En CI/CD, injecter les secrets via les mécanismes du fournisseur (secrets chiffrés, variables masquées).
