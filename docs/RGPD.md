# Données personnelles (RGPD) — notes du projet

*Mis à jour le 4 décembre 2026, après le rendez-vous avec l’avocate.* Base de travail pour l’équipe, **pas un document juridique**. Le texte public est dans `src/components/legal/MentionsContent.astro` (page `/informations-legales`).

## Traitements

| Traitement | Données | Où | Durée |
| --- | --- | --- | --- |
| Demandes par téléphone, SMS, e-mail | Coordonnées, contenu de la demande | Messagerie de Céline (Google) | À valider par l’avocat |
| Formulaire de contact et assistant Jojo | Nom, téléphone, e-mail, commune, message. Aucune donnée de santé | Envoyé par e-mail à Céline (Gmail), rien en base. **Coupé** tant que `CONTACT_FORM_ENABLED` est à false | Dans la messagerie de Céline |
| Espace familles | Compte (nom, e-mail, mot de passe haché), carnet, messages, photos, agenda, documents | PostgreSQL (Neon, Francfort) | Pendant l’accompagnement, puis effacement **6 mois après la fin** (avis de l’avocate du 04/12/2026 : le temps des démarches de succession) |
| Sessions, invitations, mots de passe oubliés | Empreintes de jetons | PostgreSQL | Session 30 jours ; invitation 14 jours ; réinitialisation 1 h |
| Totaux de visites | Jour, page, provenance, nombre. Ni IP, ni appareil, ni parcours | `visit_counts` | 25 mois |
| Personnes différentes (avec accord) | Empreinte du cookie, jours de visite | `visit_visitors` | 13 mois |
| Preuve de l’accord | Empreinte, version du bandeau, date | `cookie_consents` | 13 mois ; effacée en cas de refus |
| Limitation de débit | Adresse IP, en mémoire seulement | Serveur (Upstash si configuré) | 15 minutes |

## Avis de l’avocate (04/12/2026)

- **Accord à chaque collecte** : chaque formulaire qui demande des informations personnelles affiche une case d’accord non cochée, qui dit où elles partent (Gmail, Google). Fait pour le formulaire de contact et Jojo (`data_consent`, obligatoire côté serveur).
- **Droit à l’image** : un oui/non pour chaque point (photo, vidéo, diffusion, puis chaque support). Photos d’enfants : signature des parents.
- **Cookies et totaux de visites** : rien de plus à faire selon elle (couvert par le contrat avec l’hébergeur).
- **Associations et clubs** : ce ne sont pas des consommateurs. Le médiateur n’est pas obligatoire tant que Céline est salariée ; elle le garde pour plus tard.

**Interdit dans l’espace familles** : données de santé. **Photos** : accord écrit obligatoire ; photos d’enfants jamais sur l’internet public.

## Cookies

| Cookie | Rôle | Durée | Accord |
| --- | --- | --- | --- |
| `sdcj_choix` | Retient la réponse au bandeau | 6 mois | Non (nécessaire) |
| `sdcj_session` | Connexion à l’espace familles | 30 jours au plus | Non (nécessaire) |
| `sdcj_visite` | Compte les personnes différentes | 6 mois | **Oui** |

La carte Google ne se charge qu’au clic. Changer l’usage d’un cookie : augmenter `CONSENT_VERSION` (`src/lib/cookie-choice.ts`) pour présenter le bandeau à nouveau.

## Comptage sans cookie

Après un premier geste du visiteur, un script envoie au site la page et la provenance calculées par le serveur ; le geste n’est pas enregistré. La page n’envoie ni identifiant ni caractéristique de l’appareil. Les navigateurs qui demandent à ne pas être suivis (GPC, DNT) ne sont pas comptés. **Question posée à l’avocat : ces totaux peuvent-ils se passer d’accord ?**

## Accès et prestataires

- Céline ; chaque proche, pour son seul dossier ; l’administration informatique, pour l’assistance technique.
- Vercel (site, fonctions à Francfort), Neon (base à Francfort), OVHcloud (domaine), Google (messagerie). Vercel, Neon et Google sont des sociétés américaines : garanties de transfert à vérifier.

## Droits

Accès, rectification, effacement, limitation, opposition, portabilité, retrait de l’accord : auprès de Céline, coordonnées sur `/informations-legales`. Réclamation possible auprès de la CNIL. Un dossier s’efface entièrement depuis ses réglages.

## À faire

- [ ] Avis de l’avocat : comptage, durées, adresse affichée, transferts, hébergement de données de santé
- [ ] Reporter cet avis dans `MentionsContent.astro`, `CgvContent.astro` et `/consentement`
- [ ] Sauvegardes de la base avant la première vraie famille

Mesures techniques : [SECURITE.md](SECURITE.md).
