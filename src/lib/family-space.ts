/**
 * Espace familles : règles d'accès, invitations et photos.
 *
 * Règle d'or : un proche ne voit QUE les dossiers auxquels il est rattaché (Membership).
 * Céline (rôle admin) voit tous les dossiers. Chaque page et chaque API passe par
 * `canAccessDossier` avant de lire ou d'écrire quoi que ce soit.
 */
import sharp from "sharp";
import { createSessionToken, hashSessionToken } from "@/lib/auth-crypto";
import { query, queryOne, transaction } from "@/lib/db";

export type SpaceUser = NonNullable<App.Locals["user"]>;

export const INVITATION_TTL_DAYS = 14;
/** Limite du corps de requête sur Vercel (4,5 Mo) : les photos sont réduites dans le navigateur avant l'envoi. */
export const MAX_PHOTO_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_PHOTOS_PER_POST = 12;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isAdmin(user: App.Locals["user"]): boolean {
  return user?.role === "admin";
}

export function isValidId(id: unknown): id is string {
  return typeof id === "string" && UUID.test(id);
}

export async function canAccessDossier(user: App.Locals["user"], dossierId: string): Promise<boolean> {
  if (!user || !isValidId(dossierId)) return false;
  const row = isAdmin(user)
    ? await queryOne("select 1 from dossiers where id = $1", [dossierId])
    : await queryOne("select 1 from memberships where dossier_id = $1 and user_id = $2", [dossierId, user.id]);
  return Boolean(row);
}

export type DossierSummary = { id: string; name: string };

export async function listDossiersFor(user: SpaceUser): Promise<DossierSummary[]> {
  if (isAdmin(user)) return query<DossierSummary>("select id, name from dossiers order by name");
  return query<DossierSummary>(
    "select d.id, d.name from dossiers d join memberships m on m.dossier_id = d.id where m.user_id = $1 order by d.name",
    [user.id],
  );
}

/* ---------- Invitations ---------- */

export async function createInvitation(dossierId: string, label: string): Promise<string> {
  const token = createSessionToken();
  await query("insert into invitations (dossier_id, label, token_hash, expires_at) values ($1, $2, $3, $4)", [
    dossierId,
    label,
    hashSessionToken(token),
    new Date(Date.now() + INVITATION_TTL_DAYS * 24 * 60 * 60 * 1000),
  ]);
  return token;
}

export type PendingInvitation = { id: string; label: string; createdAt: Date; expiresAt: Date };

/** Liens envoyés, ni utilisés ni expirés. */
export async function listPendingInvitations(dossierId: string): Promise<PendingInvitation[]> {
  return query<PendingInvitation>(
    `select id, label, created_at as "createdAt", expires_at as "expiresAt" from invitations
      where dossier_id = $1 and used_at is null and expires_at > now() order by created_at desc`,
    [dossierId],
  );
}

export type ValidInvitation = { id: string; dossierId: string; dossierName: string; label: string };

export async function findValidInvitation(token: string | null | undefined): Promise<ValidInvitation | null> {
  if (!token || token.length > 128) return null;
  return queryOne<ValidInvitation>(
    `select i.id, i.dossier_id as "dossierId", d.name as "dossierName", i.label
       from invitations i join dossiers d on d.id = i.dossier_id
      where i.token_hash = $1 and i.used_at is null and i.expires_at > now()`,
    [hashSessionToken(token)],
  );
}

/** Rattache le compte au dossier de l'invitation et la marque comme utilisée (usage unique, en une seule requête). */
export async function acceptInvitation(token: string, userId: string): Promise<ValidInvitation | null> {
  const inv = await findValidInvitation(token);
  if (!inv) return null;
  const claimed = await queryOne(
    `with claimed as (
       update invitations set used_at = now(), used_by = $2 where id = $1 and used_at is null returning dossier_id
     ), linked as (
       insert into memberships (dossier_id, user_id) select dossier_id, $2 from claimed on conflict do nothing
     )
     select dossier_id from claimed`,
    [inv.id, userId],
  );
  return claimed ? inv : null;
}

/**
 * Crée le compte d'un proche ET consomme son invitation en bloc : si le lien vient d'être utilisé
 * par quelqu'un d'autre, aucun compte n'est créé (null).
 */
export async function registerWithInvitation(
  token: string,
  user: { name: string; email: string; passwordHash: string },
): Promise<{ id: string; name: string; email: string; role: string } | null> {
  return transaction(async (q) => {
    const [inv] = await q(
      `update invitations set used_at = now()
        where token_hash = $1 and used_at is null and expires_at > now() returning id, dossier_id`,
      [hashSessionToken(token)],
    );
    if (!inv) return null;
    const [row] = await q(
      "insert into users (name, email, password_hash, role) values ($1, $2, $3, 'family') returning id, name, email, role",
      [user.name, user.email, user.passwordHash],
    );
    await q("insert into memberships (dossier_id, user_id) values ($1, $2)", [inv.dossier_id, row.id]);
    await q("update invitations set used_by = $2 where id = $1", [inv.id, row.id]);
    return row as { id: string; name: string; email: string; role: string };
  });
}

/* ---------- Photos (stockées dans Postgres, servies uniquement aux membres du dossier) ---------- */

/**
 * Ré-encode la photo (WebP, 1600 px max) : poids réduit et métadonnées supprimées
 * (position GPS, modèle de téléphone…). Lève une erreur si ce n'est pas une image.
 */
export async function storePhoto(input: Buffer, dossierId: string, uploadedBy: string): Promise<string> {
  const webp = await sharp(input, { limitInputPixels: 60_000_000 })
    .rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();
  const row = await queryOne<{ id: string }>(
    `insert into files (dossier_id, uploaded_by, kind, content_type, size, data)
     values ($1, $2, 'photo', 'image/webp', $3, $4) returning id`,
    [dossierId, uploadedBy, webp.length, webp],
  );
  return row!.id;
}

/** Dossier d'une photo, sans charger l'image (pour vérifier l'accès d'abord). */
export async function findPhoto(photoId: string): Promise<{ dossierId: string; length: number } | null> {
  if (!isValidId(photoId)) return null;
  return queryOne<{ dossierId: string; length: number }>(
    `select dossier_id as "dossierId", size as length from files where id = $1 and kind = 'photo'`,
    [photoId],
  );
}

export async function readPhoto(photoId: string): Promise<Buffer | null> {
  const row = await queryOne<{ data: Buffer }>("select data from files where id = $1 and kind = 'photo'", [photoId]);
  return row?.data ?? null;
}

/** Garde seulement les photos qui appartiennent bien au dossier (empêche de « voler » une photo d'un autre dossier). */
export async function photosOfDossier(photoIds: string[], dossierId: string): Promise<string[]> {
  const valid = photoIds.filter(isValidId).map((id) => id.toLowerCase());
  if (valid.length === 0) return [];
  const rows = await query<{ id: string }>(
    "select id from files where id = any($1::uuid[]) and dossier_id = $2 and kind = 'photo'",
    [valid, dossierId],
  );
  const owned = new Set(rows.map((r) => r.id));
  return valid.filter((id) => owned.has(id));
}

/* ---------- Fil du dossier ---------- */

export type PostView = {
  id: string;
  kind: "visite" | "message";
  text: string;
  authorName: string;
  authorRole: "family" | "admin";
  authorId: string | null;
  visitDate: Date | null;
  createdAt: Date;
  photoIds: string[];
};

export async function listPosts(dossierId: string, limit = 60): Promise<PostView[]> {
  return query<PostView>(
    `select id, kind, text, author_name as "authorName", author_role as "authorRole", author_id as "authorId",
            visit_date as "visitDate", created_at as "createdAt", photo_ids as "photoIds"
       from posts where dossier_id = $1 order by created_at desc limit $2`,
    [dossierId, limit],
  );
}

/* ---------- Sécurité des requêtes ---------- */

/**
 * Refuse les requêtes d'écriture venant d'un autre site (en plus du cookie SameSite=Lax).
 * Compare seulement le nom d'hôte : derrière un proxy, le port vu par le serveur peut différer.
 */
export function isSameOriginRequest(request: Request, url: URL): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite) return fetchSite === "same-origin";
  const origin = request.headers.get("origin");
  if (!origin) return false;
  // Noms d'hôte acceptés : celui vu par Astro et ceux réellement reçus (Host, ou X-Forwarded-Host derrière un proxy).
  const hostnameOf = (host: string | null) => (host ? host.split(",")[0].trim().replace(/:\d+$/, "").toLowerCase() : "");
  const accepted = new Set(
    [url.hostname, hostnameOf(request.headers.get("host")), hostnameOf(request.headers.get("x-forwarded-host"))].filter(Boolean),
  );
  try {
    return accepted.has(new URL(origin).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

/* ---------- Garde commune des routes d'API ---------- */

type GuardContext = { request: Request; url: URL; locals: App.Locals };
type GuardOptions = { write?: boolean; adminOnly?: boolean; dossierId?: string };

/**
 * Vérifie, dans cet ordre : base configurée, même origine (pour les écritures), connexion,
 * rôle administrateur si demandé, accès au dossier si un dossier est visé.
 * Renvoie une réponse d'erreur, ou null si tout est en ordre.
 */
export async function guard(ctx: GuardContext, opts: GuardOptions = {}): Promise<Response | null> {
  const { isDbConfigured } = await import("@/lib/db-config");
  if (!isDbConfigured()) return json({ ok: false, error: "Espace familles pas encore activé." }, 503);
  if (opts.write && !isSameOriginRequest(ctx.request, ctx.url)) {
    return json({ ok: false, error: "Requête refusée." }, 403);
  }
  const user = ctx.locals.user;
  if (!user) return json({ ok: false, error: "Veuillez vous connecter." }, 401);
  if (opts.adminOnly && !isAdmin(user)) return json({ ok: false, error: "Réservé à Céline." }, 403);
  if (opts.dossierId !== undefined && !(await canAccessDossier(user, opts.dossierId))) {
    // 404 plutôt que 403 : on ne révèle pas l'existence d'un dossier auquel on n'a pas accès.
    return json({ ok: false, error: "Dossier introuvable." }, 404);
  }
  return null;
}

export async function readJson(request: Request): Promise<unknown> {
  const len = Number(request.headers.get("content-length") ?? "0");
  if (len > 65536) throw new Error("too-large");
  return request.json();
}

/* ---------- Réglages d'un dossier (Céline) ---------- */

/**
 * Efface définitivement un dossier et tout ce qu'il contient (carnet, photos, messages, agenda, documents, invitations).
 * Les comptes des proches qui n'ont plus aucun autre dossier sont effacés aussi : on ne garde pas leurs coordonnées.
 */
export async function deleteDossier(dossierId: string): Promise<{ accounts: number }> {
  return transaction(async (q) => {
    const members = (await q("select user_id from memberships where dossier_id = $1", [dossierId])).map((m) => m.user_id);
    await q("delete from dossiers where id = $1", [dossierId]);
    const removed = await q(
      `delete from users u where u.id = any($1::uuid[]) and u.role = 'family'
          and not exists (select 1 from memberships m where m.user_id = u.id) returning u.id`,
      [members],
    );
    return { accounts: removed.length };
  });
}

/** Nombre de comptes qui partiraient avec le dossier (pour prévenir avant). */
export async function accountsOnlyInDossier(dossierId: string): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `select count(*)::int as n from memberships m join users u on u.id = m.user_id
      where m.dossier_id = $1 and u.role = 'family'
        and not exists (select 1 from memberships o where o.user_id = m.user_id and o.dossier_id <> $1)`,
    [dossierId],
  );
  return row?.n ?? 0;
}
