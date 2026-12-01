/**
 * Base de connaissances de Jojo, l'assistant du site (sans IA).
 * Tout est construit à partir des mêmes données que les pages (tarifs, catalogue,
 * FAQ, communes) : si Céline change un prix ou une activité, Jojo suit tout seul.
 *
 * Règles de contenu respectées ici comme sur le site :
 * - à domicile, Céline est salariée de la famille (emploi direct, CESU) : on donne le coût
 *   total de l'heure en premier, puis le coût après crédit d'impôt, plus discret, « sous conditions » ;
 * - pas de numéro SAP, pas de facture aux familles, pas d'aide des caisses de retraite promise ;
 * - ateliers collectifs : vendus aux structures, 80 € la séance ;
 * - publics : seniors autonomes, personnes temporairement immobilisées, parents solos
 *   (garde d'enfants de plus de 3 ans, en journée hors week-end) ;
 * - aucune mention des activités en pause.
 */
import {
  ATELIER,
  COUT_EMPLOYEUR_HORAIRE as C,
  IK_EUR_PAR_KM,
  MENTION_TVA,
  SALAIRE_NET_HORAIRE_EUR as S,
  coutMensuel,
  euros,
} from "@/lib/tarif";
import { COMMUNES_ZONE, EXCLUSIONS, INCLUS, POLES } from "@/lib/catalogue";
import { CONTACT_PHONE, CONTACT_PHONE_E164, HOME_FAQ, MORE_FAQ } from "@/lib/seo";

export type Mood = "bonjour" | "reflechit" | "agenda" | "joie" | "guide" | "oups" | "telephone";

export type ChatAction = {
  label: string;
  /** Lien vers une page du site ; `#ancre` pour une section */
  href?: string;
  /** Démarre un parcours dans le chat */
  flow?: "booking" | "question";
  /** Enchaîne sur un autre sujet */
  intent?: string;
  primary?: boolean;
};

export type PriceLine = { label: string; ttc: number; unit: string; net?: number; netUnit?: string };

export type Answer = {
  text: string[];
  list?: string[];
  prices?: PriceLine[];
  /** Petite mention en bas de bulle (conditions, sources) */
  note?: string;
  actions?: ChatAction[];
  /** Sujets proposés ensuite (identifiants d'intentions) */
  next?: string[];
  mood?: Mood;
};

export type Intent = {
  id: string;
  /** Libellé court pour les puces de suggestion */
  chip: string;
  /** Mots-clés (normalisés, sans accents). « ! » devant = mot très parlant. */
  keys: string[];
  answer: Answer;
};

const faq = (q: string) => [...HOME_FAQ, ...MORE_FAQ].find((f) => f.question.startsWith(q))?.answer ?? "";
const pole = (id: string) => POLES.find((p) => p.id === id)!;
const activites = (id: string) => pole(id).activites.map((a) => (a.detail ? `${a.nom} : ${a.detail}` : a.nom));
const CREDIT_NOTE =
  "Céline est salariée de la famille (emploi direct, CESU) : salaire + cotisations. Crédit d’impôt de 50 %, sous conditions (art. 199 sexdecies du CGI). Montants indicatifs, calculés chaque mois par l’Urssaf.";
const MODE_EMPLOI: ChatAction = { label: "Comment rémunérer Céline", href: "/remunerer-celine" };
const TEL: ChatAction = { label: `Appeler ${CONTACT_PHONE}`, href: `tel:${CONTACT_PHONE_E164}` };
const BOOK: ChatAction = { label: "Demander la visite offerte", flow: "booking", primary: true };

export const PHONE = { display: CONTACT_PHONE, e164: CONTACT_PHONE_E164 };
export const COMMUNES = COMMUNES_ZONE;
export const RATE = { heure: C.standard.avantCredit, net: C.standard.apresCredit };

export const INTENTS: Intent[] = [
  {
    id: "rdv",
    chip: "Prendre rendez-vous",
    keys: ["!rendez vous", "!rdv", "!reserver", "!creneau", "prendre", "disponibilite", "dispo", "inscrire", "inscription service", "demande", "commencer", "rappeler", "rappel", "!visite offerte"],
    answer: {
      text: ["Avec plaisir ! Je vous pose quelques questions ici, ça prend une minute. Céline vous rappelle ensuite pour fixer le jour exact de la visite d’évaluation offerte."],
      actions: [{ label: "C’est parti", flow: "booking", primary: true }, TEL],
      mood: "agenda",
    },
  },
  {
    id: "tarifs",
    chip: "Les tarifs",
    keys: ["!prix", "!tarif", "!combien", "!cout", "coute", "cher", "payer", "euro", "euros", "budget", "heure", "salaire"],
    answer: {
      text: [
        `À domicile, vous employez Céline directement et la déclarez par le CESU. Son salaire : ${S} € net de l’heure, congés payés inclus. Avec les cotisations, une heure vous coûte :`,
      ],
      prices: [
        { label: "Moins de 80 ans", ttc: C.standard.avantCredit, unit: "/ heure", net: C.standard.apresCredit, netUnit: "après crédit d’impôt*" },
        { label: "80 ans et plus, APA ou PCH", ttc: C.exonere.avantCredit, unit: "/ heure", net: C.exonere.apresCredit, netUnit: "après crédit d’impôt*" },
      ],
      note: CREDIT_NOTE,
      actions: [MODE_EMPLOI, { label: "Simuler mon budget", href: "/offres#simulateur" }],
      next: ["emploi", "credit", "ateliers", "rdv"],
      mood: "guide",
    },
  },
  {
    id: "emploi",
    chip: "Employer Céline (CESU)",
    keys: ["!cesu", "!emploi direct", "!particulier employeur", "employeur", "salarie", "salariee", "declarer", "declaration", "!contrat de travail", "urssaf", "cheque emploi", "!forfait", "!formule", "!pack", "abonnement", "offre", "offres"],
    answer: {
      text: ["Pour l’accompagnement à domicile, pas de forfait ni de facture : vous devenez particulier employeur et déclarez Céline par le CESU. En pratique :"],
      list: [
        "Vous créez votre compte employeur sur cesu.urssaf.fr",
        "Un contrat de travail écrit est obligatoire au-delà de 3 h par semaine, ou au-delà de 4 semaines de suite",
        "Avec Cesu+ et l’avance immédiate (accord de Céline), l’Urssaf ne prélève que la moitié",
        "Chaque mois, vous déclarez les heures avant le 5 du mois suivant",
      ],
      actions: [MODE_EMPLOI, BOOK],
      next: ["tarifs", "credit", "apa"],
      mood: "guide",
    },
  },
  {
    id: "ateliers",
    chip: "Ateliers pour structures",
    keys: ["!atelier", "!ateliers", "!ehpad", "!residence", "!ccas", "club", "clubs", "collectif", "collective", "groupe", "animation", "residents", "seance collective"],
    answer: {
      text: [`Pour les EHPAD, résidences autonomie, CCAS, associations et clubs, Céline anime des ateliers collectifs : ${ATELIER.prixEur} € net la séance de ${ATELIER.duree}, ${ATELIER.participants}, matériel fourni.`],
      list: [
        `Déplacement compris jusqu’à ${ATELIER.kmInclusAllerRetour} km aller-retour autour de Corbarieu ; au-delà, ${euros(IK_EUR_PAR_KM)} / km`,
        `Cycle type de ${ATELIER.cycleSeances} séances : ${ATELIER.cyclePrixEur} €`,
        `Devis, bon de commande et facture ; paiement à ${ATELIER.delaiPaiementJours} jours`,
      ],
      note: `${MENTION_TVA}.`,
      actions: [{ label: "Demander un devis", href: "/contact?pack=ateliers&objet=ateliers#formulaire", primary: true }, { label: "Voir les ateliers", href: "/offres#ateliers" }],
      next: ["partenaires", "contact"],
    },
  },
  {
    id: "credit",
    chip: "Crédit d’impôt",
    keys: ["!impot", "!credit", "fiscal", "!attestation fiscale", "deduction", "deduire", "reduction", "!avance immediate", "rembourse", "remboursement", "moitie", "50", "aide financiere", "aides", "financer", "financement"],
    answer: {
      text: [
        "En emploi direct aussi, la moitié du salaire et des cotisations vous revient : crédit d’impôt de 50 %, que vous soyez imposable ou non, dans la limite des plafonds.",
        "Avec le service Cesu+ et l’avance immédiate (à activer avec l’accord de Céline), l’Urssaf ne vous prélève que la moitié chaque mois.",
      ],
      list: [
        "L’attestation fiscale annuelle est dans votre espace employeur Cesu (Céline n’en délivre pas).",
        "Pour les sorties, le crédit d’impôt ne vaut que si l’accompagnement comprend aussi des heures au domicile.",
      ],
      note: "Article 199 sexdecies du CGI.",
      actions: [MODE_EMPLOI, { label: "Voir les aides", href: "/offres#aides" }],
      next: ["apa", "cesu", "tarifs"],
      mood: "guide",
    },
  },
  {
    id: "cesu",
    chip: "CESU préfinancés",
    keys: ["!cesu prefinance", "!cesu prefinances", "prefinance", "prefinances", "titre", "titres", "mutuelle"],
    answer: {
      text: ["Si vous recevez des CESU préfinancés, ils peuvent payer tout ou partie du salaire de Céline, avec son accord. Le crédit d’impôt ne porte alors que sur la part que vous payez vous-même."],
      actions: [MODE_EMPLOI],
      next: ["credit", "emploi"],
    },
  },
  {
    id: "apa",
    chip: "APA, PCH, 80 ans",
    keys: ["!apa", "!pch", "mdph", "departement", "aide sociale", "conseil departemental", "exoneration", "exonere", "80 ans", "70 ans"],
    answer: {
      text: [
        "À 80 ans et plus (et non plus 70 ans depuis juillet 2026), ou avec l’APA ou la PCH, une partie des cotisations patronales est exonérée : une heure revient alors à environ " +
          `${euros(C.exonere.avantCredit)}, soit ${euros(C.exonere.apresCredit)} après crédit d’impôt.`,
        "L’APA peut aussi payer une aide à domicile employée en direct, si le plan d’aide du Département le prévoit.",
      ],
      note: "Exonération automatique à 80 ans, sur demande pour l’APA ou la PCH, plafonnée chaque mois.",
      actions: [{ label: "En savoir plus", href: "/remunerer-celine#exoneration" }],
      next: ["credit", "dependance"],
    },
  },
  {
    id: "paiement",
    chip: "Moyens de paiement",
    keys: ["!paiement", "!payer comment", "virement", "cheque", "carte bancaire", "!espece", "!especes", "!liquide", "regler", "facture"],
    answer: {
      text: [
        "Familles : c’est un salaire, déclaré par le CESU. Le plus simple est le service Cesu+ : l’Urssaf prélève et verse le salaire à Céline pour vous.",
        "Structures (ateliers) : facture à 30 jours, par virement ou chèque.",
      ],
      actions: [MODE_EMPLOI, { label: "Conditions des ateliers", href: "/informations-legales#cgv" }],
      next: ["credit", "emploi"],
    },
  },
  {
    id: "activites",
    chip: "Les activités",
    keys: ["!activite", "!activites", "!service", "!services", "prestation", "prestations", "proposez", "programme", "occuper", "pole", "poles"],
    answer: {
      text: ["Céline propose trois pôles d’activités, qu’on peut mélanger selon les envies du jour :"],
      list: POLES.map((p) => `${p.titre} (${p.dureeMin.toLowerCase()})`),
      actions: [{ label: "Voir toutes les activités", href: "/services" }],
      next: ["compagnie", "sorties", "repit"],
      mood: "guide",
    },
  },
  {
    id: "compagnie",
    chip: "Compagnie & lien social",
    keys: ["!compagnie", "lecture", "lire", "jeux", "jeu", "memoire", "mots croises", "discuter", "discussion", "parler", "isole", "isolement", "solitude", "seul", "seule", "musique", "photo", "photos", "puzzle", "creatif", "couture", "perles", "mandala", "vernis", "manucure", "cafe", "the", "recit de vie", "souvenirs"],
    answer: {
      text: [pole("compagnie").accroche, "Au programme, au choix :"],
      list: activites("compagnie"),
      actions: [{ label: "Voir ce pôle", href: "/services#compagnie" }],
      next: ["sorties", "tarifs", "rdv"],
    },
  },
  {
    id: "sorties",
    chip: "Sorties & balades",
    keys: ["!sortie", "!sorties", "!balade", "!promenade", "!promener", "marcher", "marche", "courses", "commerces", "opticien", "pharmacie", "exposition", "jardin", "jardinage", "dehors", "accompagner", "accompagnement rendez vous", "mobilite"],
    answer: {
      text: [pole("mobilite").accroche, "Les sorties durent au moins 2 h :"],
      list: activites("mobilite"),
      note: "Pour le crédit d’impôt, seules les heures passées au domicile comptent.",
      actions: [{ label: "Voir ce pôle", href: "/services#mobilite" }],
      next: ["compagnie", "tarifs", "rdv"],
    },
  },
  {
    id: "repit",
    chip: "Répit & vie pratique",
    keys: ["!repit", "souffler", "relais", "relayer", "courrier", "papiers", "administratif", "demarches", "tablette", "ordinateur", "internet", "vie pratique"],
    answer: {
      text: [pole("repit").accroche],
      list: activites("repit"),
      actions: [{ label: "Voir ce pôle", href: "/services#repit" }],
      next: ["enfants", "aidants", "rdv"],
    },
  },
  {
    id: "enfants",
    chip: "Garde d’enfants",
    keys: ["!enfant", "!enfants", "!garde", "bebe", "nounou", "baby", "parent solo", "maman solo", "papa solo", "famille monoparentale", "ecole", "mercredi", "fils", "fille"],
    answer: {
      text: [
        "Oui, pour les parents solos : Céline peut garder ponctuellement des enfants de plus de 3 ans, en journée et hors week-end.",
        "La garde des enfants de moins de 3 ans n’est pas proposée.",
      ],
      actions: [{ label: "Voir le pôle Répit", href: "/services#repit" }, BOOK],
      next: ["tarifs", "credit"],
    },
  },
  {
    id: "aidants",
    chip: "Pour les aidants",
    keys: ["!aidant", "!aidants", "fatigue", "epuise", "epuisement", "soutien", "!proche aidant"],
    answer: {
      text: [faq("Les aidants")],
      actions: [BOOK],
      next: ["repit", "carnet"],
    },
  },
  {
    id: "public",
    chip: "Pour qui ?",
    keys: ["!pour qui", "public", "senior", "seniors", "personne agee", "ages", "retraite", "!convalescence", "immobilise", "operation", "hopital", "!fracture", "platre", "jambe"],
    answer: {
      text: ["L’accompagnement s’adresse à trois publics :"],
      list: [
        "Les seniors autonomes",
        "Les personnes temporairement immobilisées (convalescence, retour à domicile)",
        "Les parents solos (garde d’enfants de plus de 3 ans, en journée hors week-end)",
      ],
      next: ["dependance", "activites"],
    },
  },
  {
    id: "role",
    chip: "Le rôle de Céline",
    keys: ["!prevention", "!fragile", "fragilite", "fragilise", "l autonomie", "!preservation", "!role", "observer", "observation", "reperer", "reperage", "!coordinatrice", "structurante", "!stimulation", "stimuler", "!cognitif", "cognitive", "cognitives", "motricite", "motrice", "motrices", "multi competences", "competences", "substitue"],
    answer: {
      text: [
        "Auprès des personnes fragiles, Céline est une présence structurante, au service de la prévention du quotidien et de la préservation de l’autonomie. Son rôle tient en trois mots :",
      ],
      list: [
        "Observer : l’humeur, l’envie de faire, les habitudes, le cadre de vie",
        "Repérer : ce qui change (fatigue inhabituelle, isolement, obstacle dans la maison)",
        "Transmettre : à la famille via le carnet de sourires, et vers les professionnels compétents si c’est utile, avec votre accord",
      ],
      note: "Coordinatrice de proximité, elle ne se substitue pas aux familles : elle favorise les échanges et respecte l’histoire familiale. Ses activités multi-compétences stimulent les capacités cognitives et motrices.",
      actions: [{ label: "Sa façon de travailler", href: "/a-propos#facon" }],
      next: ["activites", "carnet", "rdv"],
    },
  },
  {
    id: "dependance",
    chip: "Personnes dépendantes",
    keys: ["!dependant", "!dependante", "!dependance", "!alzheimer", "!parkinson", "grabataire", "alite", "gir", "ehpad", "!perte d autonomie", "!perte de l autonomie"],
    answer: { text: [faq("Intervenez-vous")], next: ["public", "medical"] },
  },
  {
    id: "medical",
    chip: "Soins et médical",
    keys: ["!medical", "!soin", "soins", "infirmier", "infirmiere", "!toilette", "!laver", "habiller", "medicament", "medicaments", "nursing", "pansement", "piqure", "paramedical", "douche"],
    answer: {
      text: [faq("Est-ce du médical")],
      list: EXCLUSIONS,
      next: ["public", "activites"],
    },
  },
  {
    id: "situation",
    chip: "Une situation particulière",
    keys: ["handicap", "fauteuil", "pmr", "mobilite reduite", "particulier", "particuliere", "specifique"],
    answer: {
      text: ["Chaque situation est différente : le plus simple est d’en parler directement avec Céline. La visite d’évaluation est faite pour ça, et elle est offerte."],
      actions: [BOOK, TEL],
      mood: "telephone",
    },
  },
  {
    id: "zone",
    chip: "Zone d’intervention",
    keys: ["!zone", "!secteur", "!commune", "communes", "ville", "villes", "venez", "deplacez", "deplacement", "frais", "kilometre", "km", "intervenez", "habite", "region", "alentours", "corbarieu", "montauban", "tarn et garonne"],
    answer: {
      text: ["Céline part de Corbarieu. Dans ces communes, son trajet jusqu’à chez vous n’est pas à votre charge :"],
      list: COMMUNES_ZONE,
      note: `Trajets faits pour vous pendant l’intervention (courses, rendez-vous) : ${euros(IK_EUR_PAR_KM)} / km, prévus au contrat. Au-delà de la zone : au cas par cas.`,
      actions: [{ label: "Voir la carte", href: "/a-propos#zone" }],
      next: ["rdv", "tarifs"],
      mood: "guide",
    },
  },
  {
    id: "deroule",
    chip: "Comment ça se passe ?",
    keys: ["!comment ca marche", "!comment ca se passe", "etapes", "etape", "deroulement", "deroule", "fonctionne", "fonctionnement", "debuter", "premiere fois", "procedure"],
    answer: {
      text: ["Quatre étapes, sans engagement au départ :"],
      list: [
        "Premier échange, par téléphone ou formulaire",
        "Visite d’évaluation offerte à domicile (environ 45 min)",
        "Contrat de travail et déclaration CESU (on vous guide), puis les visites à votre rythme",
        "Suivi et ajustements grâce au carnet et à l’espace familles",
      ],
      actions: [{ label: "Voir les étapes", href: "/services#deroule" }, BOOK],
      next: ["visite", "emploi"],
      mood: "guide",
    },
  },
  {
    id: "visite",
    chip: "La visite offerte",
    keys: ["!evaluation", "premiere visite", "gratuit", "gratuite", "offerte", "offert", "essai", "rencontrer", "rencontre", "sans engagement"],
    answer: {
      text: ["La visite d’évaluation est offerte : environ 45 minutes à domicile, avec la famille si vous le souhaitez, pour cerner les besoins et le rythme. Sans engagement."],
      actions: [BOOK],
      next: ["deroule", "tarifs"],
      mood: "agenda",
    },
  },
  {
    id: "duree",
    chip: "Durée des visites",
    keys: ["!duree", "combien de temps", "minimum", "minimale", "longtemps", "frequence", "combien de fois", "regulier", "reguliere", "par semaine"],
    answer: {
      text: ["Une visite dure au moins 1 h, et au moins 2 h pour les sorties.", faq("Comment fixez-vous")],
      next: ["tarifs", "emploi"],
    },
  },
  {
    id: "horaires",
    chip: "Jours et horaires",
    keys: ["!horaire", "!horaires", "jour", "jours", "week end", "weekend", "samedi", "dimanche", "soir", "nuit", "matin", "apres midi", "quand", "ouvert"],
    answer: {
      text: [
        "Les jours et heures se fixent ensemble, selon vos besoins, lors de la visite d’évaluation.",
        "Pour la garde d’enfants (parents solos), c’est en journée et hors week-end.",
      ],
      actions: [BOOK],
      next: ["ouverture", "duree"],
    },
  },
  {
    id: "ouverture",
    chip: "Date d’ouverture",
    keys: ["!ouverture", "!ouvrir", "!ouvre", "!ouvrez", "lancement", "2027", "janvier", "debut", "quand commencez"],
    answer: {
      text: ["Le Sourire de Jojo ouvre le 2 janvier 2027. Vous pouvez déjà faire votre demande : Céline vous recontacte pour organiser la visite d’évaluation."],
      actions: [BOOK],
    },
  },
  {
    id: "inclus",
    chip: "Ce qui est compris",
    keys: ["!inclus", "compris", "comprend", "materiel", "fourni", "fournit", "apporte", "apporter"],
    answer: { text: ["Pour chaque famille, sans supplément :"], list: [...INCLUS, "Le matériel des activités, apporté par Céline"], next: ["carnet", "tarifs"] },
  },
  {
    id: "carnet",
    chip: "Le carnet de sourires",
    keys: ["!carnet", "sourires", "journal", "suivi", "nouvelles", "liaison", "raconter"],
    answer: {
      text: ["Le carnet de sourires est rempli à chaque visite : petits faits marquants, préférences, photos, envies. Pas un dossier médical : une histoire à plusieurs voix.", "Les familles peuvent aussi suivre les visites à distance dans l’espace familles."],
      actions: [{ label: "Découvrir le carnet", href: "/services#carnet" }],
      next: ["espace"],
    },
  },
  {
    id: "espace",
    chip: "Espace familles",
    keys: ["!espace familles", "!espace famille", "!compte", "connexion", "connecter", "identifiant", "mot de passe", "!s inscrire", "creer un compte", "login", "acces"],
    answer: {
      text: ["Chaque famille accompagnée reçoit un compte personnel pour suivre les visites. Il se crée avec le lien d’invitation envoyé par Céline, une fois l’accompagnement mis en place."],
      actions: [{ label: "Se connecter", href: "/compte/connexion" }, { label: "Mot de passe oublié", href: "/compte/mot-de-passe-oublie" }],
      next: ["carnet", "rdv"],
    },
  },
  {
    id: "contrat",
    chip: "Contrat et signature",
    keys: ["!contrat", "signer", "signature", "engagement", "resilier", "resiliation", "devis"],
    answer: {
      text: [faq("Comment se passe la signature"), "Il n’y a aucun engagement au moment de la visite d’évaluation."],
      actions: [MODE_EMPLOI, { label: "Contrat des ateliers", href: "/informations-legales#contrat" }],
      next: ["annulation", "emploi"],
    },
  },
  {
    id: "annulation",
    chip: "Annuler une visite",
    keys: ["!annuler", "!annulation", "reporter", "report", "decaler", "absent", "empeche", "malade"],
    answer: {
      text: [
        "Prévenez dès que possible, par téléphone ou message. À domicile, les absences et annulations suivent votre contrat de travail et la convention collective des particuliers employeurs ; pour les ateliers, le délai est précisé au devis.",
        "Si Céline doit annuler (maladie, force majeure), elle vous propose un report au plus vite.",
      ],
      actions: [{ label: "Conditions d’annulation", href: "/informations-legales#annulation" }, TEL],
    },
  },
  {
    id: "difficile",
    chip: "Les jours difficiles",
    keys: ["difficile", "mauvais jour", "fatigue du jour", "pas envie", "humeur", "triste"],
    answer: { text: [faq("Que se passe-t-il")], next: ["duree"] },
  },
  {
    id: "celine",
    chip: "Qui est Céline ?",
    keys: ["!celine", "!qui etes", "!vous etes qui", "c est qui", "fondatrice", "histoire", "parcours", "presentation", "pourquoi jojo", "nom jojo", "boiteries"],
    answer: {
      text: ["Céline Meunier Ben Neji a fondé Le Sourire de Jojo à Corbarieu. Tout a commencé avec sa maman, et un livre tombé au bon moment : Faire de nos boiteries une danse.", "Jojo, c’est le surnom qui rassemble le sourire, la légèreté et la dignité."],
      actions: [{ label: "Lire son histoire", href: "/a-propos#histoire" }],
      next: ["role", "formation", "rdv"],
    },
  },
  {
    id: "formation",
    chip: "Sa formation",
    keys: ["!formation", "!formee", "!diplome", "diplomee", "attestation", "!attestation de formation", "!certificat de formation", "qualification", "qualifiee"],
    answer: {
      text: [
        "Céline est formée : elle a obtenu l’attestation de réussite « Dame / homme de compagnie » de DC Formation, pour la formation « Maintien du lien social et prévention des risques chez le senior fragile » (novembre 2026).",
      ],
      actions: [{ label: "Voir l’attestation", href: "/documents/attestation-formation-celine-ben-neji.pdf" }, { label: "Son histoire", href: "/a-propos#histoire" }],
      next: ["role", "activites", "rdv"],
    },
  },
  {
    id: "bot",
    chip: "Qui es-tu ?",
    keys: ["!qui es tu", "!tu es qui", "robot", "!ia", "intelligence artificielle", "humain", "chatgpt", "bot", "jojo"],
    answer: {
      text: ["Je suis Jojo, l’assistant du site ! Je ne suis pas une intelligence artificielle : je connais simplement tout le site par cœur, et je peux transmettre votre demande à Céline."],
      next: ["rdv", "tarifs", "activites"],
      mood: "bonjour",
    },
  },
  {
    id: "legal",
    chip: "Informations légales",
    keys: ["!cgv", "!mentions legales", "conditions generales", "legal", "!siret", "siren", "sap", "nova", "!mediateur", "!mediation", "!litige", "reclamation", "plainte", "assurance", "rgpd", "donnees", "confidentialite", "confidentiel", "vie privee"],
    answer: {
      text: [
        "Le Sourire de Jojo, c’est Céline Meunier Ben Neji, entrepreneure individuelle (EI), SIRET 132 633 868 00014. Ce n’est pas un organisme de services à la personne : à domicile, Céline est salariée de la famille ; les ateliers pour les structures sont facturés par sa micro-entreprise.",
        "Mentions légales, conditions des ateliers, annulation, consentement et contrat sont réunis sur une seule page. Ce qui se dit à la maison reste à la maison : les données sont traitées dans le cadre du RGPD.",
        "Médiation de la consommation (clients particuliers) : NotreAccord Consommation (mediation-consommation.notreaccord.com).",
      ],
      actions: [{ label: "Informations légales", href: "/informations-legales" }],
    },
  },
  {
    id: "partenaires",
    chip: "Partenariats",
    keys: ["!partenaire", "!partenariat", "professionnel", "ccas", "association", "collaborer", "collaboration", "structure"],
    answer: {
      text: ["Le réseau de partenaires locaux est en construction (santé, mairies, structures locales), pour orienter sans jamais remplacer les soins. Pour devenir partenaire, le plus simple est d’écrire via le formulaire.", "Vous êtes une structure ? Céline propose aussi des ateliers collectifs, sur devis."],
      actions: [{ label: "Proposer un partenariat", href: "/contact?objet=partenariat#formulaire" }, { label: "Les ateliers", href: "/offres#ateliers" }],
    },
  },
  {
    id: "contact",
    chip: "Contacter Céline",
    keys: ["!telephone", "!appeler", "!numero", "joindre", "contacter", "contact", "mail", "email", "e mail", "ecrire", "message", "adresse"],
    answer: {
      text: [`Vous pouvez joindre Céline au ${CONTACT_PHONE}, ou lui laisser une demande ici : je la lui transmets.`],
      actions: [TEL, { label: "Laisser une demande", flow: "booking", primary: true }, { label: "Formulaire de contact", href: "/contact#formulaire" }],
      mood: "telephone",
    },
  },
];

export const INTENT_BY_ID = Object.fromEntries(INTENTS.map((i) => [i.id, i]));

/** Réponses hors catalogue */
export const URGENCE: Answer = {
  text: [
    "En cas d’urgence vitale, appelez tout de suite les secours : le 15 (SAMU), le 18 (pompiers) ou le 112. Le 114 par SMS pour les personnes sourdes ou malentendantes.",
    "Céline n’est pas un service d’urgence.",
  ],
  actions: [{ label: "Appeler le 15", href: "tel:15", primary: true }, { label: "Appeler le 112", href: "tel:112" }],
  next: ["contact"],
  mood: "telephone",
};

export const MERCI: Answer = { text: ["Avec plaisir ! Autre chose ?"], next: ["rdv", "tarifs", "activites"], mood: "joie" };
export const BONJOUR: Answer = { text: ["Bonjour ! Posez-moi votre question, ou choisissez un sujet :"], next: ["rdv", "tarifs", "activites", "zone"], mood: "bonjour" };
export const AU_REVOIR: Answer = { text: ["Au revoir, et belle journée ! Je reste là, en bas à droite, si besoin."], mood: "joie" };

/** Suggestions d'accueil selon la page visitée */
export const PAGE_HINTS: Record<string, { text: string; next: string[] }> = {
  "/": { text: "Je connais le site par cœur. Je peux vous renseigner, calculer un prix ou demander une visite pour vous.", next: ["rdv", "tarifs", "activites", "zone", "credit", "espace"] },
  "/services": { text: "Vous regardez les activités : je peux vous détailler un pôle ou vous dire ce qui est compris.", next: ["compagnie", "sorties", "repit", "rdv"] },
  "/offres": { text: "Une question de prix ? Dites-moi un nombre d’heures, par exemple « 3 h par semaine », et je calcule.", next: ["emploi", "credit", "apa", "ateliers"] },
  "/remunerer-celine": { text: "Une question sur le CESU, le contrat ou l’avance immédiate ? Demandez-moi.", next: ["emploi", "credit", "apa", "rdv"] },
  "/a-propos": { text: "Envie d’en savoir plus sur Céline ou sur la zone ? Demandez-moi.", next: ["celine", "role", "zone", "rdv"] },
  "/contact": { text: "Je peux remplir la demande avec vous, ici, en quelques questions.", next: ["rdv", "contact", "zone"] },
  "/informations-legales": { text: "Je peux vous résumer un point : annulation, contrat, paiement…", next: ["annulation", "contrat", "paiement", "legal"] },
};

/** Calcul du coût mensuel à partir d'un nombre d'heures (même base que le simulateur) */
export function priceFor(hours: number, per: "seance" | "semaine" | "mois"): Answer {
  const actions: ChatAction[] = [{ label: "Simuler sur la page Tarifs", href: "/offres#simulateur" }, BOOK];
  if (per === "seance") {
    return {
      text: [`Pour une visite de ${hours} h, salaire et cotisations compris :`],
      prices: [
        { label: "Moins de 80 ans", ttc: Math.round(hours * C.standard.avantCredit * 100) / 100, unit: "", net: Math.round(hours * C.standard.apresCredit * 100) / 100, netUnit: "après crédit d’impôt*" },
        { label: "80 ans et plus, APA ou PCH", ttc: Math.round(hours * C.exonere.avantCredit * 100) / 100, unit: "", net: Math.round(hours * C.exonere.apresCredit * 100) / 100, netUnit: "après crédit d’impôt*" },
      ],
      note: CREDIT_NOTE,
      actions,
      next: ["emploi", "credit"],
      mood: "guide",
    };
  }
  const monthHours = per === "semaine" ? hours * 4 : hours;
  const a = coutMensuel(monthHours, "standard");
  const b = coutMensuel(monthHours, "exonere");
  const text = [per === "semaine" ? `${hours} h par semaine, c’est environ ${monthHours} h par mois (4 semaines). Salaire et cotisations compris :` : `Pour ${hours} h par mois, salaire et cotisations compris :`];
  if (per === "semaine" && hours > 3) text.push("Au-delà de 3 h par semaine, un contrat de travail écrit est obligatoire : on le prépare ensemble.");
  return {
    text,
    prices: [
      { label: "Moins de 80 ans", ttc: a.avantCredit, unit: "/ mois", net: a.apresCredit, netUnit: "/ mois après crédit d’impôt*" },
      { label: "80 ans et plus, APA ou PCH", ttc: b.avantCredit, unit: "/ mois", net: b.apresCredit, netUnit: "/ mois après crédit d’impôt*" },
    ],
    note: CREDIT_NOTE,
    actions,
    next: ["emploi", "credit"],
    mood: "guide",
  };
}
