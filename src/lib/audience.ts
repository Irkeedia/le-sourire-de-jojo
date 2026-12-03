/**
 * Mesure des visites du site public, faite maison (aucun service extérieur).
 *
 * Deux niveaux :
 *  1. Pour tout le monde : des totaux par jour (page ouverte, provenance), sans cookie, sans adresse IP,
 *     sans navigateur enregistré. La page n'est comptée qu'après un vrai geste (souris, doigt, clavier) :
 *     les robots qui se font passer pour un navigateur ouvrent la page mais ne la touchent pas.
 *  2. Seulement avec l'accord du visiteur : un cookie maison (sdcj_visite) pour compter les personnes
 *     différentes. La base ne garde que son empreinte ; un refus efface tout.
 *
 * Les personnes connectées à l'espace familles (Céline, Mathieu, les proches) ne sont pas comptées.
 */
import type { AstroCookies } from "astro";
import { createSessionToken, hashSessionToken } from "@/lib/auth-crypto";
import { COOKIE_CHOICE, COOKIE_VISITOR, CONSENT_DAYS, CONSENT_VERSION, choiceValue, parseChoice, type CookieChoice } from "@/lib/cookie-choice";
import { query, queryOne, transaction } from "@/lib/db";
import { isDbConfigured } from "@/lib/db-config";

/** Pages comptées : toute autre adresse est ignorée (la base ne peut pas être remplie d'adresses inventées). */
export const PAGE_LABELS: Record<string, string> = {
  "/": "Accueil",
  "/services": "Services",
  "/offres": "Tarifs & aides",
  "/a-propos": "À propos",
  "/contact": "Contact",
  "/remunerer-celine": "Comment rémunérer Céline",
  "/dame-de-compagnie-montauban": "Dame de compagnie à Montauban",
  "/informations-legales": "Informations légales",
  "/carte": "Carte de visite digitale",
};

export const SOURCE_LABELS: Record<string, string> = {
  google: "Google",
  moteur: "Autre moteur de recherche",
  reseaux: "Réseaux sociaux",
  "qr-carte": "QR code de la carte",
  "qr-flyer": "QR code du flyer",
  direct: "Adresse tapée, QR code, mail ou message",
  autre: "Lien sur un autre site",
};

/** Durées de conservation, reprises dans les mentions légales. */
const KEEP_COUNTS_MONTHS = 25;
const KEEP_VISITORS_MONTHS = 13;

/**
 * Premier jour affiché. Avant le 4 décembre 2026, le compteur laissait passer des robots : ces jours restent
 * dans la base mais n'apparaissent plus. Réglable par AUDIENCE_SINCE (utilisé par les tests).
 */
const COUNT_SINCE = (typeof process !== "undefined" && process.env.AUDIENCE_SINCE?.match(/^\d{4}-\d{2}-\d{2}$/)?.[0]) || "2026-12-04";
const RELIABLE = `day >= date '${COUNT_SINCE}'`;

const TODAY = "(now() at time zone 'Europe/Paris')::date";
const BOTS =
  /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|monitor|uptime|scan|fetch|curl|wget|python|axios|java\/|go-http|okhttp|node|facebookexternalhit|whatsapp|telegram|discord|embed|inspectiontool|site-verification/i;

/** Termine le travail après l'envoi de la page : le visiteur n'attend jamais la base. */
function inBackground(work: Promise<unknown>): void {
  const safe = work.catch((e) => console.error("Compteur de visites:", e instanceof Error ? e.message : e));
  const vercel = (globalThis as Record<symbol, { get?: () => { waitUntil?: (p: Promise<unknown>) => void } } | undefined>)[
    Symbol.for("@vercel/request-context")
  ];
  vercel?.get?.()?.waitUntil?.(safe);
}

/** Ni robot déclaré, ni navigateur dont la personne a demandé à ne pas être suivie. */
function isCountable(headers: Headers): boolean {
  if (headers.get("sec-gpc") === "1" || headers.get("dnt") === "1") return false;
  const ua = headers.get("user-agent") ?? "";
  return /mozilla/i.test(ua) && !BOTS.test(ua);
}

function isRealPageOpening(headers: Headers): boolean {
  if (!isCountable(headers)) return false;
  const dest = headers.get("sec-fetch-dest");
  if (dest) return dest === "document";
  // Anciens navigateurs (vieux iPad…) qui n'envoient pas cet en-tête.
  return /safari|firefox/i.test(headers.get("user-agent") ?? "") && Boolean(headers.get("accept-language"));
}

const bareHost = (host: string | null | undefined) =>
  (host ?? "").split(",")[0].trim().replace(/:\d+$/, "").toLowerCase().replace(/^www\./, "");

/** Provenance de la page ouverte ; "interne" quand on vient d'une autre page du site. */
function sourceOf(request: Request, url: URL, siteHost: string | undefined): string {
  const src = url.searchParams.get("src");
  const { headers } = request;
  if (headers.get("sec-fetch-site") === "same-origin") return "interne";
  if (src === "carte" || src === "flyer") return `qr-${src}`;
  const referer = headers.get("referer");
  if (!referer) return "direct";
  let host = "";
  try {
    host = bareHost(new URL(referer).hostname);
  } catch {
    return "direct";
  }
  const own = [url.hostname, headers.get("host"), headers.get("x-forwarded-host"), siteHost].map(bareHost);
  if (own.includes(host)) return "interne";
  if (/^mail\.|^outlook\.|\.android\.gm$|^webmail\./.test(host)) return "direct";
  if (/(^|\.)google\.(com?\.)?[a-z]{2,3}$/.test(host) || host === "com.google.android.googlequicksearchbox") return "google";
  if (/(^|\.)(bing|duckduckgo|qwant|ecosia|yahoo|startpage|lilo|brave)\.(com?\.)?[a-z]{2,3}$/.test(host)) return "moteur";
  if (/(^|\.)(facebook|instagram|linkedin|tiktok|pinterest|youtube|twitter|x|threads|snapchat)\.[a-z]+$|^t\.co$|^lnkd\.in$|^youtu\.be$|^com\.facebook\./.test(host))
    return "reseaux";
  return "autre";
}

/**
 * Appelé par le middleware avant l'envoi d'une page : provenance à inscrire dans la page, ou undefined si
 * cette ouverture ne doit pas être comptée. Rien n'est enregistré à ce stade (voir src/scripts/visite.ts).
 */
export function visitToMeasure(request: Request, url: URL, signedIn: boolean, siteHost?: string): { page: string; source: string } | undefined {
  if (request.method !== "GET" || signedIn || !isDbConfigured()) return undefined;
  const page = url.pathname.replace(/\/+$/, "") || "/";
  if (!Object.hasOwn(PAGE_LABELS, page) || !isRealPageOpening(request.headers)) return undefined;
  return { page, source: sourceOf(request, url, siteHost) };
}

/** Page ouverte, signalée par le navigateur après un vrai geste du visiteur. Renvoie false si elle ne compte pas. */
export function recordVisit(request: Request, cookies: AstroCookies, page: unknown, source: unknown): boolean {
  if (typeof page !== "string" || typeof source !== "string") return false;
  if (!Object.hasOwn(PAGE_LABELS, page) || (source !== "interne" && !Object.hasOwn(SOURCE_LABELS, source))) return false;
  if (!isDbConfigured() || !isCountable(request.headers)) return false;

  const arrival = source === "interne" ? 0 : 1;
  const visitor = parseChoice(cookies.get(COOKIE_CHOICE)?.value) === "oui" ? cookies.get(COOKIE_VISITOR)?.value : undefined;

  inBackground(
    (async () => {
      await query(
        `insert into visit_counts (day, path, source, views, arrivals) values (${TODAY}, $1, $2, 1, $3)
         on conflict (day, path, source) do update set views = visit_counts.views + 1, arrivals = visit_counts.arrivals + $3`,
        [page, source, arrival],
      );
      if (visitor) {
        // Uniquement si l'accord est bien enregistré : un cookie inventé ne compte pas.
        await query(
          `insert into visit_visitors (day, visitor_hash)
           select ${TODAY}, visitor_hash from cookie_consents where visitor_hash = $1 on conflict do nothing`,
          [hashSessionToken(visitor)],
        );
      }
      if (Math.random() < 0.02) await purge();
    })(),
  );
  return true;
}

async function purge(): Promise<void> {
  await query(`delete from visit_counts where day < ${TODAY} - interval '${KEEP_COUNTS_MONTHS} months'`);
  await query(`delete from visit_visitors where day < ${TODAY} - interval '${KEEP_VISITORS_MONTHS} months'`);
  await query(`delete from cookie_consents where accepted_at < now() - interval '${KEEP_VISITORS_MONTHS} months'`);
}

/** Enregistre le choix du visiteur. Accepter : cookie maison + preuve. Refuser : tout est effacé. */
export async function saveCookieChoice(cookies: AstroCookies, choice: CookieChoice): Promise<void> {
  const maxAge = CONSENT_DAYS * 24 * 60 * 60;
  const base = { path: "/", sameSite: "lax" as const, secure: import.meta.env.PROD };
  const current = cookies.get(COOKIE_VISITOR)?.value;

  if (choice === "oui") {
    const token = createSessionToken();
    const hash = hashSessionToken(token);
    await transaction(async (q) => {
      if (current) await forget(q, hashSessionToken(current));
      await q("insert into cookie_consents (visitor_hash, version) values ($1, $2)", [hash, CONSENT_VERSION]);
      await q(`insert into visit_visitors (day, visitor_hash) values (${TODAY}, $1)`, [hash]);
    });
    cookies.set(COOKIE_VISITOR, token, { ...base, httpOnly: true, maxAge });
  } else if (current) {
    cookies.delete(COOKIE_VISITOR, { path: "/" });
    try {
      await transaction((q) => forget(q, hashSessionToken(current)));
    } catch (e) {
      // Le refus s'applique quand même : sans le cookie, ces lignes ne désignent plus personne.
      console.error("Effacement du visiteur:", e);
    }
  }
  cookies.set(COOKIE_CHOICE, choiceValue(choice), { ...base, httpOnly: false, maxAge });
}

async function forget(q: (text: string, params?: unknown[]) => Promise<unknown>, hash: string): Promise<void> {
  await q("delete from visit_visitors where visitor_hash = $1", [hash]);
  await q("delete from cookie_consents where visitor_hash = $1", [hash]);
}

/* ---------- Chiffres pour Céline ---------- */

export type AudienceStats = {
  arrivals: number;
  /** Null tant que le comptage ne couvre pas toute la période précédente. */
  previousArrivals: number | null;
  views: number;
  visitors: number;
  since: Date | null;
  series: { day: string; arrivals: number; views: number }[];
  pages: { path: string; views: number }[];
  sources: { source: string; arrivals: number }[];
};

/** `days` jours, aujourd'hui compris ; la courbe est par jour, par semaine (3 mois) ou par mois (12 mois). */
export async function audienceStats(days: number): Promise<AudienceStats> {
  const from = `${TODAY} - ($1::int - 1)`;
  const unit = days > 92 ? "month" : days > 31 ? "week" : "day";
  await purge();
  const [totals, series, pages, sources, visitors] = await Promise.all([
    queryOne<{ arrivals: number; views: number; previous: number | null; since: Date | null }>(
      `select coalesce(sum(arrivals) filter (where day >= ${from}), 0)::int as arrivals,
              coalesce(sum(views) filter (where day >= ${from}), 0)::int as views,
              case when min(day) <= ${from} - $1::int then coalesce(sum(arrivals) filter (where day < ${from} and day >= ${from} - $1::int), 0)::int end as previous,
              min(day)::timestamptz as since
         from visit_counts where ${RELIABLE}`,
      [days],
    ),
    query<{ day: string; arrivals: number; views: number }>(
      `select to_char(g.d, 'YYYY-MM-DD') as day, coalesce(sum(v.arrivals), 0)::int as arrivals, coalesce(sum(v.views), 0)::int as views
         from generate_series(date_trunc('${unit}', (${from})::timestamp), ${TODAY}::timestamp, interval '1 ${unit}') as g(d)
         left join visit_counts v on date_trunc('${unit}', v.day::timestamp) = g.d and v.day >= ${from} and v.${RELIABLE}
        group by g.d order by g.d`,
      [days],
    ),
    query<{ path: string; views: number }>(
      `select path, sum(views)::int as views from visit_counts where ${RELIABLE} and day >= ${from} group by path order by 2 desc, 1`,
      [days],
    ),
    query<{ source: string; arrivals: number }>(
      `select source, sum(arrivals)::int as arrivals from visit_counts where ${RELIABLE} and day >= ${from} and arrivals > 0 group by source order by 2 desc, 1`,
      [days],
    ),
    queryOne<{ n: number }>(`select count(distinct visitor_hash)::int as n from visit_visitors where ${RELIABLE} and day >= ${from}`, [days]),
  ]);
  return {
    arrivals: totals?.arrivals ?? 0,
    views: totals?.views ?? 0,
    previousArrivals: totals?.previous ?? null,
    since: totals?.since ?? null,
    visitors: visitors?.n ?? 0,
    series,
    pages,
    sources,
  };
}

/** Arrivées des 7 derniers jours, pour la carte de l'accueil de l'espace. Null si la table n'existe pas encore. */
export async function arrivalsLastWeek(): Promise<number | null> {
  try {
    const row = await queryOne<{ n: number }>(`select coalesce(sum(arrivals), 0)::int as n from visit_counts where ${RELIABLE} and day >= ${TODAY} - 6`);
    return row?.n ?? 0;
  } catch (e) {
    console.error("Visites de la semaine:", e);
    return null;
  }
}
