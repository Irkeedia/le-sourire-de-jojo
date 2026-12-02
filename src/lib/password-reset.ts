/**
 * Mot de passe oublié : jetons à usage unique (1 h), stockés hachés.
 * Une réinitialisation ferme toutes les sessions ouvertes du compte.
 */
import { createSessionToken, hashPassword, hashSessionToken } from "@/lib/auth-crypto";
import { query, queryOne, transaction } from "@/lib/db";

export const RESET_TTL_MS = 60 * 60 * 1000;

export async function createPasswordReset(userId: string): Promise<string> {
  const token = createSessionToken();
  await query("delete from password_resets where expires_at < now() - interval '1 day'");
  await query("insert into password_resets (user_id, token_hash, expires_at) values ($1, $2, $3)", [
    userId,
    hashSessionToken(token),
    new Date(Date.now() + RESET_TTL_MS),
  ]);
  return token;
}

export function resetLink(origin: string, token: string): string {
  return new URL(`/compte/reinitialiser?jeton=${encodeURIComponent(token)}`, origin).href;
}

/** Le jeton est-il encore valable ? (pour afficher le formulaire) */
export async function findValidReset(token: string | null | undefined): Promise<{ userName: string } | null> {
  if (!token || token.length > 128) return null;
  return queryOne<{ userName: string }>(
    `select u.name as "userName"
       from password_resets r join users u on u.id = r.user_id
      where r.token_hash = $1 and r.used_at is null and r.expires_at > now()`,
    [hashSessionToken(token)],
  );
}

/** Change le mot de passe si le jeton est valable (et le consomme). Renvoie l'identifiant du compte. */
export async function consumePasswordReset(token: string, newPassword: string): Promise<string | null> {
  if (!token || token.length > 128) return null;
  const tokenHash = hashSessionToken(token);
  if (!(await queryOne("select 1 from password_resets where token_hash = $1 and used_at is null and expires_at > now()", [tokenHash]))) return null;
  const passwordHash = await hashPassword(newPassword);
  return transaction(async (q) => {
    const [reset] = await q(
      `update password_resets set used_at = now()
        where token_hash = $1 and used_at is null and expires_at > now()
        returning user_id as "userId"`,
      [tokenHash],
    );
    if (!reset) return null;
    const userId = String(reset.userId);
    await q("update users set password_hash = $2 where id = $1", [userId, passwordHash]);
    await q("delete from sessions where user_id = $1", [userId]);
    // Les autres liens encore valables pour ce compte ne servent plus à rien.
    await q("update password_resets set used_at = now() where user_id = $1 and used_at is null", [userId]);
    return userId;
  });
}
