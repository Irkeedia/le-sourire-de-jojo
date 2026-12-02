import type { APIRoute } from "astro";
import { hashPassword, verifyPassword } from "@/lib/auth-crypto";
import { query, queryOne } from "@/lib/db";
import { guard, json, readJson } from "@/lib/family-space";
import { changePasswordSchema } from "@/lib/zod-auth";

export const prerender = false;

/** Changer son mot de passe depuis « Mon compte » (mot de passe actuel exigé). */
export const POST: APIRoute = async (ctx) => {
  const denied = await guard(ctx, { write: true });
  if (denied) return denied;

  let body: unknown;
  try {
    body = await readJson(ctx.request);
  } catch {
    return json({ ok: false, error: "Corps invalide." }, 400);
  }
  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) return json({ ok: false, errors: parsed.error.flatten().fieldErrors }, 422);

  const userId = ctx.locals.user!.id;
  const user = await queryOne<{ passwordHash: string }>(`select password_hash as "passwordHash" from users where id = $1`, [userId]);
  if (!user || !(await verifyPassword(parsed.data.current, user.passwordHash))) {
    return json({ ok: false, errors: { current: ["Mot de passe actuel incorrect."] } }, 403);
  }
  await query("update users set password_hash = $2 where id = $1", [userId, await hashPassword(parsed.data.password)]);
  return json({ ok: true });
};
