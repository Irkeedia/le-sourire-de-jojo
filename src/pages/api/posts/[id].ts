import type { APIRoute } from "astro";
import { canAccessDossier, guard, isAdmin, isValidId, json } from "@/lib/family-space";
import { queryOne, transaction } from "@/lib/db";

export const prerender = false;

/** Supprimer une publication (Céline, ou l'auteur du message) — ses photos sont supprimées avec. */
export const DELETE: APIRoute = async (ctx) => {
  const denied = await guard(ctx, { write: true });
  if (denied) return denied;
  const user = ctx.locals.user!;
  const id = ctx.params.id ?? "";
  if (!isValidId(id)) return json({ ok: false, error: "Publication introuvable." }, 404);

  const post = await queryOne<{ dossierId: string; authorId: string | null; photoIds: string[] }>(
    `select dossier_id as "dossierId", author_id as "authorId", photo_ids as "photoIds" from posts where id = $1`,
    [id],
  );
  if (!post || !(await canAccessDossier(user, post.dossierId))) {
    return json({ ok: false, error: "Publication introuvable." }, 404);
  }
  if (!isAdmin(user) && post.authorId !== user.id) {
    return json({ ok: false, error: "Vous ne pouvez supprimer que vos propres messages." }, 403);
  }

  await transaction(async (q) => {
    await q("delete from posts where id = $1", [id]);
    await q("delete from files where id = any($1::uuid[]) and dossier_id = $2 and kind = 'photo'", [post.photoIds, post.dossierId]);
  });
  return json({ ok: true });
};
