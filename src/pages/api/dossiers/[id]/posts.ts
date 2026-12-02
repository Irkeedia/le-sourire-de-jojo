import type { APIRoute } from "astro";
import { queryOne } from "@/lib/db";
import { guard, json, photosOfDossier, readJson } from "@/lib/family-space";
import { postSchema } from "@/lib/zod-auth";

export const prerender = false;

/**
 * Publier une visite dans le carnet de sourires (Céline uniquement) :
 * texte, date et photos déjà envoyées dans CE dossier.
 * Les proches écrivent dans la messagerie (/api/dossiers/[id]/messages).
 */
export const POST: APIRoute = async (ctx) => {
  const dossierId = ctx.params.id ?? "";
  const denied = await guard(ctx, { write: true, adminOnly: true, dossierId });
  if (denied) return denied;
  const user = ctx.locals.user!;

  let body: unknown;
  try {
    body = await readJson(ctx.request);
  } catch {
    return json({ ok: false, error: "Corps invalide." }, 400);
  }
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) return json({ ok: false, errors: parsed.error.flatten().fieldErrors }, 422);

  const photoIds = await photosOfDossier(parsed.data.photoIds, dossierId);
  if (!parsed.data.text && photoIds.length === 0) {
    return json({ ok: false, errors: { text: ["Écrivez un mot."] } }, 422);
  }

  const post = await queryOne<{ id: string }>(
    `insert into posts (dossier_id, author_id, author_name, author_role, kind, text, visit_date, photo_ids)
     values ($1, $2, $3, $4, 'visite', $5, $6, $7::uuid[]) returning id`,
    [
      dossierId,
      user.id,
      user.name,
      user.role,
      parsed.data.text,
      parsed.data.visitDate ? new Date(`${parsed.data.visitDate}T12:00:00Z`) : null,
      photoIds,
    ],
  );
  return json({ ok: true, id: post!.id }, 201);
};
