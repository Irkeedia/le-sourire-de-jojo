import type { APIRoute } from "astro";
import { query, queryOne } from "@/lib/db";
import { canAccessDossier, guard, isValidId, json } from "@/lib/family-space";

export const prerender = false;

/** Céline retire une visite de l'agenda. */
export const DELETE: APIRoute = async (ctx) => {
  const denied = await guard(ctx, { write: true, adminOnly: true });
  if (denied) return denied;
  const id = ctx.params.id ?? "";
  if (!isValidId(id)) return json({ ok: false, error: "Visite introuvable." }, 404);

  const appointment = await queryOne<{ dossierId: string }>(`select dossier_id as "dossierId" from appointments where id = $1`, [id]);
  if (!appointment || !(await canAccessDossier(ctx.locals.user, appointment.dossierId))) {
    return json({ ok: false, error: "Visite introuvable." }, 404);
  }
  await query("delete from appointments where id = $1", [id]);
  return json({ ok: true });
};
