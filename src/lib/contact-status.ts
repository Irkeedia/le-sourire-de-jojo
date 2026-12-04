/**
 * Formulaire de contact et envoi de demandes par Jojo.
 * false tant que le site n'a ni boîte mail (CONTACT_TO_EMAIL + SMTP_*) ni base de données sur Vercel :
 * on affiche le téléphone à la place, pour ne perdre aucun message. Ouvert le 04/12/2026 (Gmail de Céline, envoi testé).
 */
export const CONTACT_FORM_ENABLED = true;

/**
 * Page de réservation Google Agenda de Céline (« APPEL DECOUVERTE », appel téléphonique ; durée et créneaux réglés par Céline dans Google).
 * Vide tant que Céline n'a pas envoyé le lien de partage : le bouton reste alors caché.
 * Seuls les liens publics de réservation Google sont acceptés (pas l'adresse de son agenda).
 */
const BOOKING_URL_RAW = "https://calendar.app.google/BDNsQZEGDxFXaxN6A"; // envoyé par Céline le 04/12/2026
export const BOOKING_URL = /^https:\/\/(calendar\.app\.google\/[A-Za-z0-9]+|calendar\.google\.com\/calendar\/appointments\/schedules\/[A-Za-z0-9_-]+)\/?(\?[^\s"<>]*)?$/.test(BOOKING_URL_RAW)
  ? BOOKING_URL_RAW
  : "";
export const BOOKING_LABEL = "Réserver un appel découverte";
