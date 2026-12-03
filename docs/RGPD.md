# Données personnelles (RGPD) — notes du projet

*Mis à jour le 3 décembre 2026.* Base de travail pour l’équipe, **pas un document juridique**. Le texte public est dans `src/components/legal/MentionsContent.astro` (page `/informations-legales`) ; il sera relu par l’avocat.

## Traitements

| Traitement | Données | Où | Durée |
| --- | --- | --- | --- |
| Demandes par téléphone, SMS, e-mail | Coordonnées, contenu de la demande | Messagerie de Céline (Google) | À valider par l’avocat |
| Formulaire de contact | — | **Coupé** : rien n’est recueilli | — |
| Espace familles | Compte (nom, e-mail, mot de passe haché), carnet, messages, photos, agenda, documents | PostgreSQL (Neon, Francfort) | Pendant l’accompagnement ; effacement possible par dossier. Proposition de 3 mois après la fin : à valider |
| Sessions, invitations, mots de passe oubliés | Empreintes de jetons | PostgreSQL | Session 30 jours ; invitation 14 jours ; réinitialisation 1 h |
| Totaux de visites | Jour, page, provenance, nombre. Ni IP, ni appareil, ni parcours | `visit_counts` | 25 mois |
| Personnes différentes (avec accord) | Empreinte du cookie, jours de visite | `visit_visitors` | 13 mois |
| Preuve de l’accord | Empreinte, version du bandeau, date | `cookie_consents` | 13 mois ; effacée en cas de refus |
| Limitation de débit | Adresse IP, en mémoire seulement | Serveur (Upstash si configuré) | 15 minutes |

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
