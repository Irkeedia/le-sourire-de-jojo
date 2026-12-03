# Cybersécurité — Le Sourire de Jojo

Ce document décrit les mesures mises en œuvre dans le code, celles à configurer sur l’infra, et la démarche en cas d’incident.

## 1. Mesures implémentées dans l’application

### 1.1 Middleware HTTP (`src/middleware.ts`)

Sur **toutes** les réponses, ajout d’en-têtes de durcissement (via `src/lib/security-headers.ts`) :

| En-tête | Rôle |
|---------|------|
| `X-Frame-Options: DENY` | Réduit le risque de clickjacking (pas d’iframe du site). |
| `X-Content-Type-Options: nosniff` | Limite le MIME-sniffing. |
| `Referrer-Policy: strict-origin-when-cross-origin` | Contrôle les fuites d’URL vers des tiers. |
| `Permissions-Policy` | Désactive par défaut caméra, micro, géoloc. etc. |
| **CSP** (`Content-Security-Policy`) | En **production** : `script-src 'self' 'nonce-…'` (sans `unsafe-inline` pour les scripts). Nonces injectés par le middleware. `style-src` conserve `unsafe-inline` (Tailwind / styles composants). |
| **HSTS** | **Activé par défaut** en production derrière HTTPS (`X-Forwarded-Proto: https`). Désactivable avec `HSTS_ENABLE=false`. Renforcé aussi via `vercel.json`. |
| **Contournement chemin Astro** | Requêtes avec en-têtes `x-astro-path` / `x_astro_path` **rejetées (403)** en attendant migration Astro 6. |
| **Origine** | `security.checkOrigin: true` dans `astro.config.mjs`. |

Paramètres optionnels :

- `CSP_REPORT_URI` : URI de collecte des rapports CSP.
- `CSP_REPORT_ONLY=true` : politique en mode « rapport seulement » (recommandé pour tester avant d’appliquer la CSP en dur).

### 1.2 Formulaire de contact (`POST /api/contact`)

Formulaire **coupé** côté site pour l’instant (`src/lib/contact-status.ts`) ; l’API reste protégée :

| Mesure | Détail |
|--------|--------|
| **Validation** | Schéma **Zod** (`src/lib/zod-contact.ts`) : types, longueurs max, format e-mail. |
| **Anti-bot léger** | Champ honeypot `website` : si rempli, réponse « succès » sans traitement (réduit le bruit sans révéler la logique aux bots simples). |
| **Limite de taille** | Corps JSON refusé au-delà de **64 Ko** (`413`). |
| **Rate limiting** | Par adresse IP dérivée de `X-Forwarded-For` / `X-Real-Ip` (`src/lib/request-ip.ts`). Défaut : **12** requêtes par **15 minutes** par IP (`CONTACT_RATE_LIMIT`, `CONTACT_RATE_WINDOW_MS`). Réponse **429** avec `Retry-After`. |

**Rate limiting distribué (recommandé sur Vercel)** : si `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN` sont définis, le compteur est partagé via **Upstash Redis** (`@upstash/ratelimit`). Sinon repli en mémoire (instance unique).

**Limites connues** : sans Upstash, le compteur mémoire est réinitialisé au redémarrage et n’est pas partagé entre instances.

### 1.2 bis Espace familles, cookies et visites

| Mesure | Détail |
|--------|--------|
| **Comptes** | Pas d’inscription libre : invitation à usage unique (14 jours). Mots de passe hachés (bcrypt). |
| **Jetons** | Sessions, invitations et réinitialisations : seule l’empreinte est en base. Réinitialisation 1 h, ferme toutes les sessions. |
| **Cloisonnement** | Chaque page (`loadDossierPage`) et API (`guard`) vérifie l’accès ; dossier inaccessible = « introuvable ». |
| **Origine** | Écritures venant d’un autre site refusées (`isSameOriginRequest`). |
| **Fichiers** | Images ré-encodées, métadonnées effacées ; PDF vérifiés ; servis aux seuls membres du dossier, cache privé. |
| **Limites par IP** | Connexion 8, export Word 30, cookies 30, visites 60, par 15 minutes. |
| **Visites** | Pages et provenances prises dans une liste fermée : la base ne peut pas être remplie d’adresses inventées. Aucune IP enregistrée. |
| **Cookies** | `sdcj_session` et `sdcj_visite` illisibles par les scripts (`HttpOnly`). |

### 1.3 Secrets et transport

- Les mots de passe SMTP et l’adresse de la base (`DATABASE_URL`) ne doivent **jamais** être commités : uniquement dans `.env` (voir `.gitignore`).
- Les messages du formulaire ne sont pas gardés en base : ils partent par e-mail uniquement.
- Préférer **SMTP TLS** (`SMTP_SECURE` selon fournisseur) et secrets injectés par l’orchestrateur (Kubernetes Secrets, variables chiffrées hébergeur).

### 1.4 Dépendances

Exécuter régulièrement :

```bash
npm audit
```

Corriger les vulnérabilités **high/critical** en priorité ; évaluer le risque pour les niveaux inférieurs (fausses pistes fréquentes).

---

## 2. Sécurité côté infrastructure (à faire hors du repo)

| Sujet | Recommandation |
|-------|----------------|
| **HTTPS** | Certificat TLS (Let’s Encrypt, CDN). Redirection HTTP → HTTPS. |
| **Proxy** | Configurer correctement **X-Forwarded-For** et **X-Forwarded-Proto** pour que l’IP client et le schéma HTTPS soient fiables (réseau de confiance uniquement). |
| **Pare-feu** | Limiter les ports exposés ; SSH par clé ; pas d’admin DB exposée sur Internet. |
| **PostgreSQL (Neon)** | Connexion chiffrée (`sslmode=require`), mot de passe propre au site, région UE (Francfort). |
| **Sauvegardes** | Plan de sauvegarde et test de restauration de la base. |
| **Journalisation** | Conserver les logs d’accès et d’erreur serveur pour investigations. |

---

## 3. RGPD et données du formulaire

Résumé opérationnel : voir [RGPD.md](RGPD.md).  
Les données transmises par le formulaire servent à **répondre à la demande** ; pas de finalité marketing sans consentement distinct.

---

## 4. Signalement de vulnérabilité

Voir [SECURITY.md](../SECURITY.md) à la racine du dépôt (contact responsable et démarche).

---

## 5. Checklist avant mise en ligne

- [ ] `.env` production renseigné, secrets hors Git  
- [ ] `UPSTASH_REDIS_REST_*` configuré sur Vercel (rate limit multi-instance)
- [ ] HTTPS actif + redirection  
- [ ] Proxy : en-têtes forwarded corrects  
- [ ] `PUBLIC_SITE_URL` en **https**  
- [ ] SMTP fonctionnel et test du formulaire avant de le rouvrir  
- [ ] `ADMIN_EMAIL` absent en production une fois le premier compte créé
- [ ] Sauvegardes de la base en place et restauration testée **avant la première vraie famille**
- [ ] Tester CSP avec `CSP_REPORT_ONLY=true` si doute  
- [ ] `npm audit` traité dans la mesure du raisonnable  

---

*Document à jour avec la structure du dépôt au moment de la rédaction ; adapter après évolutions du code.*
