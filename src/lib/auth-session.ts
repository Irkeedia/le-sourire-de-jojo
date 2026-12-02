import type { AstroCookies } from "astro";
import { createSessionToken, hashSessionToken } from "@/lib/auth-crypto";
import { query, queryOne } from "@/lib/db";
import { isDbConfigured } from "@/lib/db-config";

export const SESSION_COOKIE = "sdcj_session";

export type UserRole = "family" | "admin";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
};

const SESSION_TTL_MS = Number(import.meta.env.SESSION_TTL_DAYS ?? "30") * 24 * 60 * 60 * 1000;

function cookieOptions(maxAgeSec: number) {
  const secure = import.meta.env.PROD;
  return {
    httpOnly: true,
    secure,
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSec,
  };
}

export async function createUserSession(
  userId: string,
  cookies: AstroCookies,
): Promise<void> {
  if (!isDbConfigured()) throw new Error("Base de données indisponible.");

  const token = createSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  // Nettoyage au passage : les sessions expirées ne servent plus.
  await query("delete from sessions where expires_at < now()");
  await query("insert into sessions (user_id, token_hash, expires_at) values ($1, $2, $3)", [userId, tokenHash, expiresAt]);
  cookies.set(SESSION_COOKIE, token, cookieOptions(Math.floor(SESSION_TTL_MS / 1000)));
}

export async function destroyUserSession(cookies: AstroCookies): Promise<void> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    if (isDbConfigured()) await query("delete from sessions where token_hash = $1", [hashSessionToken(token)]);
  }
  cookies.delete(SESSION_COOKIE, { path: "/" });
}

export async function getSessionUser(cookies: AstroCookies): Promise<SessionUser | null> {
  const token = cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  if (!isDbConfigured()) return null;
  return queryOne<SessionUser>(
    `select u.id, u.email, u.name, u.role
       from sessions s join users u on u.id = s.user_id
      where s.token_hash = $1 and s.expires_at > now()`,
    [hashSessionToken(token)],
  );
}
