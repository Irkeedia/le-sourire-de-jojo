import type { APIRoute } from "astro";
import { recordVisit } from "@/lib/audience";
import { isSameOriginRequest, json, readJson } from "@/lib/family-space";

export const prerender = false;

/** Page ouverte par une vraie personne : { "page": "/services", "source": "google" }. Réponse vide, comptée ou non. */
export const POST: APIRoute = async ({ request, url, cookies, locals }) => {
  if (!isSameOriginRequest(request, url)) return json({ ok: false, error: "Requête refusée." }, 403);
  let body: unknown;
  try {
    body = await readJson(request);
  } catch {
    return json({ ok: false, error: "Corps invalide." }, 400);
  }
  const { page, source } = (body && typeof body === "object" ? body : {}) as { page?: unknown; source?: unknown };
  if (!locals.user) recordVisit(request, cookies, page, source);
  return new Response(null, { status: 204 });
};
