/** Identifiants stables pour les demandes (formulaire + API + base). */
export const PACK_IDS = ["regulier", "ponctuel", "ateliers"] as const;
export type PackId = (typeof PACK_IDS)[number];

export const PACK_LABELS: Record<PackId, string> = {
  regulier: "Accompagnement régulier à domicile (emploi direct, CESU)",
  ponctuel: "Accompagnement ponctuel à domicile (emploi direct, CESU)",
  ateliers: "Ateliers collectifs pour une structure",
};

/**
 * Anciennes formules (modèle « service à la personne » abandonné après le refus de la DDETS 82),
 * gardées pour afficher correctement les messages déjà enregistrés.
 */
const LEGACY_PACK_LABELS: Record<string, string> = {
  mensuel: "Forfait mensuel — ancienne formule",
  decouverte: "Pack découverte — ancienne formule",
  sur_mesure: "Sur-mesure — ancienne formule",
};

export function packLabel(id: string): string {
  if (id && id in PACK_LABELS) return PACK_LABELS[id as PackId];
  if (id && Object.prototype.hasOwnProperty.call(LEGACY_PACK_LABELS, id)) return LEGACY_PACK_LABELS[id];
  return id || "—";
}
