import type { APIRoute } from "astro";
import { saveCookieChoice } from "@/lib/audience";
import { isDbConfigured } from "@/lib/db-config";
import { isSameOriginRequest, json, readJson } from "@/lib/family-space";

export const prerender = false;

/** Choix du visiteur sur le cookie de visite : { "choix": "oui" | "non" }. */
export const POST: APIRoute = async ({ request, url, cookies }) => {
  if (!isSameOriginRequest(request, url)) return json({ ok: false, error: "Requête refusée." }, 403);
  let body: unknown;
  try {
    body = await readJson(request);
  } catch {
    return json({ ok: false, error: "Corps invalide." }, 400);
  }
  const choix = body && typeof body === "object" ? (body as { choix?: unknown }).choix : undefined;
  if (choix !== "oui" && choix !== "non") return json({ ok: false, error: "Choix invalide." }, 422);
  if (choix === "oui" && !isDbConfigured()) return json({ ok: false, error: "Mesure des visites indisponible." }, 503);
  try {
    await saveCookieChoice(cookies, choix);
  } catch (e) {
    console.error("Choix des cookies:", e);
    return json({ ok: false, error: "Votre choix n’a pas pu être enregistré." }, 503);
  }
  return json({ ok: true, choix });
};
