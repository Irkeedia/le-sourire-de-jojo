/**
 * Chiffres du modèle économique après le refus de la déclaration SAP (DDETS 82).
 * Source unique : fiche de faits v6 du business plan (01/12/2026). Ne rien changer ici sans la mettre à jour.
 *
 * 1. Accompagnement à domicile = emploi direct : la famille devient particulier employeur et déclare
 *    Céline par CESU. Pas de facture, pas de devis, pas de numéro SAP pour ces heures.
 * 2. Ateliers collectifs = micro-entreprise : vendus aux structures (devis, bon de commande, facture).
 */

/** Salaire demandé : 17 € net de l'heure, congés payés (10 %) inclus. */
export const SALAIRE_NET_HORAIRE_EUR = 17;
/** Équivalent brut indicatif (environ). */
export const SALAIRE_BRUT_HORAIRE_EUR = 21.77;

/** Taux du crédit d'impôt pour l'emploi d'un salarié à domicile (art. 199 sexdecies du CGI). */
export const CREDIT_IMPOT_TAUX = 0.5;

export type ProfilEmployeur = "standard" | "exonere";

/**
 * Coût réel pour la famille, par heure, salaire + cotisations.
 * - standard : moins de 80 ans, après la déduction forfaitaire de 2 €/h ;
 * - exonere : 80 ans et plus, ou bénéficiaire de l'APA ou de la PCH (exonération partielle de cotisations patronales,
 *   plafonnée chaque mois par l'Urssaf).
 */
export const COUT_EMPLOYEUR_HORAIRE: Record<ProfilEmployeur, { avantCredit: number; apresCredit: number }> = {
  standard: { avantCredit: 29.79, apresCredit: 14.89 },
  exonere: { avantCredit: 25.49, apresCredit: 12.74 },
};

/** Âge à partir duquel l'exonération est automatique (80 ans depuis juillet 2026, et non plus 70 ans). */
export const AGE_EXONERATION = 80;

/**
 * Indemnités kilométriques pour les trajets faits pour l'employeur (courses, rendez-vous), à écrire au contrat.
 * Voiture de 6 CV : minimum 0,41 €/km jusqu'à 2 000 km par an (barème de l'administration, service-public F527 ; F142).
 */
export const IK_EUR_PAR_KM = 0.41;

/** Convention collective des particuliers employeurs et de l'emploi à domicile. */
export const IDCC = "3239";

/** Ateliers collectifs pour les structures (micro-entreprise). */
export const ATELIER = {
  prixEur: 80,
  duree: "1 h à 1 h 30",
  participants: "6 à 12 participants",
  /** Rayon autour de Corbarieu (réponse de Céline, 02/12/2026). */
  rayonInclusKm: 25,
  cycleSeances: 8,
  cyclePrixEur: 640,
  acomptePct: 30,
  delaiPaiementJours: 30,
} as const;

export const MENTION_TVA = "TVA non applicable, art. 293 B du CGI";

/** « 14,89 € », « 17 € », « 640 € » */
export function euros(montant: number): string {
  const entier = Number.isInteger(montant);
  return (
    new Intl.NumberFormat("fr-FR", {
      minimumFractionDigits: entier ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(montant) + " €"
  );
}

/** Coût mensuel pour un nombre d'heures, avant et après crédit d'impôt (arrondi à l'euro). */
export function coutMensuel(heuresParMois: number, profil: ProfilEmployeur = "standard") {
  const c = COUT_EMPLOYEUR_HORAIRE[profil];
  return {
    heures: heuresParMois,
    salaireNet: Math.round(heuresParMois * SALAIRE_NET_HORAIRE_EUR),
    avantCredit: Math.round(heuresParMois * c.avantCredit),
    apresCredit: Math.round(heuresParMois * c.apresCredit),
  };
}
