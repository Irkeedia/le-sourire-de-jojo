import type { APIRoute } from "astro";
import { query } from "@/lib/db";
import { guard, isValidId, json } from "@/lib/family-space";

export const prerender = false;

/** Céline annule un lien d'invitation pas encore utilisé : il ne marche plus. */
export const DELETE: APIRoute = async (ctx) => {
  const dossierId = ctx.params.id ?? "";
  const invitationId = ctx.params.invitationId ?? "";
  const denied = await guard(ctx, { write: true, adminOnly: true, dossierId });
  if (denied) return denied;
  if (!isValidId(invitationId)) return json({ ok: false, error: "Invitation introuvable." }, 404);

  const removed = await query(
    "delete from invitations where id = $1 and dossier_id = $2 and used_at is null returning id",
    [invitationId, dossierId],
  );
  if (removed.length === 0) return json({ ok: false, error: "Cette invitation n’existe plus, ou elle a déjà été utilisée." }, 404);
  return json({ ok: true });
};
