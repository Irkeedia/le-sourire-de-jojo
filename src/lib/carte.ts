/**
 * Carte de visite digitale (page /carte) et fiche contact (/carte.vcf).
 * Réseaux sociaux : ajouter une ligne ici suffit, le bouton apparaît sur la carte et dans la fiche contact.
 */
import { CARD_PHOTO_BASE64 } from "@/lib/carte-photo";
import { CONTACT_PHONE_E164, SITE_NAME } from "@/lib/seo";

export const CARD_PATH = "/carte";
export const CARD_EMAIL = "celinebenneji5@gmail.com";
export const CARD_ROLE = "Dame de compagnie à domicile";

export type SocialName = "facebook" | "instagram" | "linkedin" | "tiktok" | "youtube";
export const SOCIAL_LABELS: Record<SocialName, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
  youtube: "YouTube",
};

/** Adresses exactes données par Céline (jamais devinées). Vide = la rubrique ne s'affiche pas. */
export const SOCIAL_LINKS: { name: SocialName; url: string; label?: string }[] = [
  { name: "facebook", url: "https://www.facebook.com/groups/1996480474320700", label: "Groupe Facebook" },
  // Lien envoyé par Céline le 03/12/2026 : linkedin.com/in/céline-ben-neji-94654910b (le « é » est encodé).
  { name: "linkedin", url: "https://www.linkedin.com/in/c%C3%A9line-ben-neji-94654910b" },
];

const esc = (v: string) => v.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** Lignes de 75 octets au plus (RFC 2426) : certains téléphones refusent les lignes trop longues. */
function fold(line: string): string {
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = new TextEncoder().encode(char).length;
    if (size + bytes > 74) {
      out.push(current);
      current = " ";
      size = 1;
    }
    current += char;
    size += bytes;
  }
  out.push(current);
  return out.join("\r\n");
}

/** vCard 3.0 : la version lue par les iPhone comme par les Android. */
export function buildVCard(siteUrl: string): string {
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${esc("Meunier Ben Neji")};${esc("Céline")};;;`,
    `FN:${esc("Céline Meunier Ben Neji")}`,
    `ORG:${esc(SITE_NAME)}`,
    `TITLE:${esc(CARD_ROLE)}`,
    `TEL;TYPE=CELL,VOICE,PREF:${CONTACT_PHONE_E164}`,
    `EMAIL;TYPE=INTERNET,WORK:${CARD_EMAIL}`,
    `URL:${siteUrl}`,
    `ADR;TYPE=WORK:;;;${esc("Corbarieu")};${esc("Tarn-et-Garonne")};;France`,
    `NOTE:${esc("Accompagnement social à domicile, Corbarieu, Montauban et alentours. Structures : ateliers collectifs sur devis.")}`,
    ...SOCIAL_LINKS.map((s) => `X-SOCIALPROFILE;TYPE=${s.name}:${s.url}`),
    `PHOTO;ENCODING=b;TYPE=JPEG:${CARD_PHOTO_BASE64}`,
    "END:VCARD",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
