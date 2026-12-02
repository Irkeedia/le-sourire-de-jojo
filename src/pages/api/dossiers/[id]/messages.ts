import type { APIRoute } from "astro";
import { queryOne } from "@/lib/db";
import { markMessagesRead } from "@/lib/dossier-data";
import { guard, json, readJson } from "@/lib/family-space";
import { messageSchema } from "@/lib/zod-auth";

export const prerender = false;

/** Écrire dans la messagerie du dossier (Céline ou un proche du dossier). */
export const POST: APIRoute = async (ctx) => {
  const dossierId = ctx.params.id ?? "";
  const denied = await guard(ctx, { write: true, dossierId });
  if (denied) return denied;
  const user = ctx.locals.user!;

  let body: unknown;
  try {
    body = await readJson(ctx.request);
  } catch {
    return json({ ok: false, error: "Corps invalide." }, 400);
  }
  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) return json({ ok: false, errors: parsed.error.flatten().fieldErrors }, 422);

  const message = await queryOne<{ id: string }>(
    "insert into messages (dossier_id, author_id, author_name, author_role, text) values ($1, $2, $3, $4, $5) returning id",
    [dossierId, user.id, user.name, user.role, parsed.data.text],
  );
  // Écrire vaut lecture : ses propres messages ne comptent pas comme « non lus ».
  await markMessagesRead(user.id, dossierId);
  return json({ ok: true, id: message!.id }, 201);
};
