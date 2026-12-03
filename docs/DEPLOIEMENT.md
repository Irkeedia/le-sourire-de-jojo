# Déploiement — Le Sourire de Jojo

## Vercel

Ce dépôt utilise le SSR Astro avec **deux adaptateurs** selon l’environnement :

- **Sur Vercel** (`VERCEL=1`, défini automatiquement par la plateforme) : **`@astrojs/vercel`** — les routes et l’API sont servies comme attendu. Sans cet adaptateur, un déploiement « Node standalone » sur Vercel provoque souvent une erreur **`404 NOT_FOUND`** sur toutes les URLs.
- **Ailleurs** (VPS, Docker, etc.) : **`@astrojs/node`** en mode `standalone`, puis `npm run start`.

Sur Vercel : connecter le dépôt Git, laisser la **commande de build** par défaut (`npm run build`), le **répertoire de sortie** est géré par l’adaptateur. Définir les variables d’environnement (voir ci-dessous) dans le tableau *Settings → Environment Variables*.

**Production** : `main` est déployée automatiquement sur `le-sourire-de-jojo.fr`, fonctions en région `fra1` (`vercel.json`). Le basculement est progressif : revérifier plusieurs fois après un déploiement.

**PostgreSQL (Neon)** : la connexion est réutilisée (pool de 5) et les coupures sont gérées ; le premier appel après inactivité peut être plus lent (cold start).

## Build

```bash
npm ci
npm run build
```

Sortie : répertoire `dist/` avec un serveur Node **standalone** (`node ./dist/server/entry.mjs` ou commande `npm run start` selon `package.json`).

## Variables d’environnement

En production, injecter les variables décrites dans [ENVIRONNEMENT.md](ENVIRONNEMENT.md) (fichier `.env` sur le serveur ou variables du PaaS).

Réglées en production :

- `PUBLIC_SITE_URL` (URL HTTPS publique, lue au build)
- `PUBLIC_ALLOW_INDEXING=true`
- `DATABASE_URL` (espace familles et visites)

Pour rouvrir le formulaire : `CONTACT_TO_EMAIL`, paramètres SMTP, puis `CONTACT_FORM_ENABLED` (voir README).

Après une modification de `db/schema.sql` : `DATABASE_URL="…" npm run db:setup` **avant** de déployer.

## Reverse proxy (recommandé)

Placer **nginx**, **Caddy**, **Traefik** ou un équivalent CDN devant Node :

- Terminaison TLS (HTTPS)
- En-têtes :
  - `X-Forwarded-For` (chaîne d’IPs clients)
  - `X-Forwarded-Proto: https`
- Rate limiting global / anti-DDoS léger en complément de l’app

Sans proxy correct, `getClientIp()` et HSTS peuvent se comporter de façon inattendue.

## Process manager

Utiliser **systemd**, **PM2**, **Docker** ou l’offre managée du cloud pour :

- redémarrage automatique en cas de crash
- logs centralisés
- variables d’environnement sécurisées

## Santé et surveillance

- Vérifier les logs applicatifs après déploiement
- `npm run build && npm run test:familles` avant de pousser
- Vérifier l’accueil, `/carte`, `/informations-legales` et `/compte/connexion` après le déploiement
- Surveiller l’espace disque (logs, sessions Astro Node si activées)

## Mises à jour

```bash
npm outdated
npm audit
```

Planifier les mises à jour de dépendances et rebuild réguliers.
