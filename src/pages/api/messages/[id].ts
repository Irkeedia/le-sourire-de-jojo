import type { APIRoute } from "astro";
import { query, queryOne } from "@/lib/db";
import { canAccessDossier, guard, isAdmin, isValidId, json } from "@/lib/family-space";

export const prerender = false;

/** Supprimer un message : Céline, ou l'auteur du message. */
export const DELETE: APIRoute = async (ctx) => {
  const denied = await guard(ctx, { write: true });
  if (denied) return denied;
  const user = ctx.locals.user!;
  const id = ctx.params.id ?? "";
  if (!isValidId(id)) return json({ ok: false, error: "Message introuvable." }, 404);

  const message = await queryOne<{ dossierId: string; authorId: string | null }>(
    `select dossier_id as "dossierId", author_id as "authorId" from messages where id = $1`,
    [id],
  );
  if (!message || !(await canAccessDossier(user, message.dossierId))) {
    return json({ ok: false, error: "Message introuvable." }, 404);
  }
  if (!isAdmin(user) && message.authorId !== user.id) {
    return json({ ok: false, error: "Vous ne pouvez supprimer que vos propres messages." }, 403);
  }
  await query("delete from messages where id = $1", [id]);
  return json({ ok: true });
};
