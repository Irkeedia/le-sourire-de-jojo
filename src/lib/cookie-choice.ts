/** Choix du visiteur sur les cookies : noms, durée et lecture (partagé par le serveur et le navigateur). */
export const COOKIE_CHOICE = "sdcj_choix";
export const COOKIE_VISITOR = "sdcj_visite";
/** 6 mois : durée conseillée par la CNIL pour garder un choix. */
export const CONSENT_DAYS = 180;
/** À augmenter si l'usage du cookie change : le bandeau est alors présenté à nouveau. */
export const CONSENT_VERSION = "1";

export type CookieChoice = "oui" | "non";

export const choiceValue = (choice: CookieChoice) => `${choice}-${CONSENT_VERSION}`;

export function parseChoice(value: string | null | undefined): CookieChoice | null {
  if (value === choiceValue("oui")) return "oui";
  if (value === choiceValue("non")) return "non";
  return null;
}
