import type { APIRoute } from "astro";
import { query, queryOne } from "@/lib/db";
import { deleteDossier, guard, json, readJson } from "@/lib/family-space";
import { deleteDossierSchema, dossierSchema } from "@/lib/zod-auth";

export const prerender = false;

/** Céline renomme un dossier. */
export const PATCH: APIRoute = async (ctx) => {
  const dossierId = ctx.params.id ?? "";
  const denied = await guard(ctx, { write: true, adminOnly: true, dossierId });
  if (denied) return denied;

  let body: unknown;
  try {
    body = await readJson(ctx.request);
  } catch {
    return json({ ok: false, error: "Corps invalide." }, 400);
  }
  const parsed = dossierSchema.safeParse(body);
  if (!parsed.success) return json({ ok: false, errors: parsed.error.flatten().fieldErrors }, 422);
  await query("update dossiers set name = $2 where id = $1", [dossierId, parsed.data.name]);
  return json({ ok: true });
};

/** Céline efface un dossier. Le nom exact doit être retapé : pas d'effacement par erreur. */
export const DELETE: APIRoute = async (ctx) => {
  const dossierId = ctx.params.id ?? "";
  const denied = await guard(ctx, { write: true, adminOnly: true, dossierId });
  if (denied) return denied;

  let body: unknown;
  try {
    body = await readJson(ctx.request);
  } catch {
    return json({ ok: false, error: "Corps invalide." }, 400);
  }
  const parsed = deleteDossierSchema.safeParse(body);
  const dossier = await queryOne<{ name: string }>("select name from dossiers where id = $1", [dossierId]);
  if (!dossier) return json({ ok: false, error: "Dossier introuvable." }, 404);
  if (!parsed.success || parsed.data.confirm !== dossier.name.trim()) {
    return json({ ok: false, error: "Le nom tapé ne correspond pas : rien n’a été effacé." }, 422);
  }
  const { accounts } = await deleteDossier(dossierId);
  return json({ ok: true, accounts });
};
