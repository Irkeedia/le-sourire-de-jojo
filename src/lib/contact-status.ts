/**
 * Formulaire de contact et envoi de demandes par Jojo.
 * false tant que le site n'a ni boîte mail (CONTACT_TO_EMAIL + SMTP_*) ni base de données sur Vercel :
 * on affiche le téléphone à la place, pour ne perdre aucun message. Remettre true une fois l'envoi testé.
 */
export const CONTACT_FORM_ENABLED = false;
