import type { APIRoute } from "astro";
import { queryOne } from "@/lib/db";
import { getAdminEmail, isDbConfigured } from "@/lib/db-config";
import { hashPassword } from "@/lib/auth-crypto";
import { createUserSession } from "@/lib/auth-session";
import { findValidInvitation, isSameOriginRequest, json, registerWithInvitation } from "@/lib/family-space";
import { registerSchema } from "@/lib/zod-auth";
import { jsonBodyTooLarge } from "@/lib/request-body";

export const prerender = false;

/**
 * Création de compte :
 * - Céline : avec l'e-mail défini dans ADMIN_EMAIL, sans invitation → compte administrateur ;
 * - un proche : uniquement avec un lien d'invitation valide → rattaché au dossier de l'invitation.
 */
export const POST: APIRoute = async ({ request, cookies, url }) => {
  if (!isDbConfigured()) {
    return json({ ok: false, error: "Espace familles pas encore activé." }, 503);
  }
  if (!isSameOriginRequest(request, url)) return json({ ok: false, error: "Requête refusée." }, 403);
  if (jsonBodyTooLarge(request)) return json({ ok: false, error: "Corps trop volumineux." }, 413);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: "Corps invalide." }, 400);
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return json({ ok: false, errors: parsed.error.flatten().fieldErrors }, 422);
  }

  const { name, password, invitation } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  const adminEmail = getAdminEmail();
  const isAdminSignup = Boolean(adminEmail) && email === adminEmail;

  try {
    const refused = () =>
      json(
        {
          ok: false,
          error:
            "Il faut un lien d’invitation valide pour créer un compte. Demandez-le à Céline (les liens expirent au bout de 14 jours).",
        },
        403,
      );
    if (!isAdminSignup && !(await findValidInvitation(invitation))) return refused();

    const passwordHash = await hashPassword(password);
    const user = isAdminSignup
      ? await queryOne<{ id: string; name: string; email: string; role: string }>(
          "insert into users (name, email, password_hash, role) values ($1, $2, $3, 'admin') returning id, name, email, role",
          [name, email, passwordHash],
        )
      : await registerWithInvitation(invitation ?? "", { name, email, passwordHash });
    if (!user) return refused();

    await createUserSession(user.id, cookies);
    return json({ ok: true, user: { name: user.name, email: user.email, role: user.role } });
  } catch (e: unknown) {
    if (e && typeof e === "object" && "code" in e && e.code === "23505") {
      return json(
        { ok: false, error: "Un compte existe déjà avec cet e-mail : connectez-vous plutôt (le lien d’invitation sera pris en compte)." },
        409,
      );
    }
    console.error("Register:", e);
    return json({ ok: false, error: "Impossible de créer le compte." }, 500);
  }
};
