import type { APIRoute } from "astro";
import { buildVCard } from "@/lib/carte";
import { resolveSiteUrl } from "@/lib/seo";

/** Fiche contact : s'ouvre directement dans Contacts (iPhone) ou se télécharge (Android, ordinateur). */
export const GET: APIRoute = ({ site, url }) =>
  new Response(buildVCard(resolveSiteUrl(site?.href, url.origin)), {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": 'inline; filename="Celine-Meunier-Ben-Neji.vcf"',
      "Cache-Control": "public, max-age=3600",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
