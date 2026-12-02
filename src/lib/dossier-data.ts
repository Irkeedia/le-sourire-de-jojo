/**
 * Données des espaces d'un dossier : messagerie, agenda, documents, album et indicateurs des tuiles.
 * Ces fonctions ne vérifient PAS l'accès : l'appelant passe d'abord par `canAccessDossier` / `guard`.
 */
import sharp from "sharp";
import { query, queryOne } from "@/lib/db";
import { isValidId, listPosts } from "@/lib/family-space";

export const PARIS_TZ = "Europe/Paris";

/* ---------- Heure de Paris ---------- */

function parisOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: PARIS_TZ,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? "0");
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  return Math.round((asUtc - Math.floor(at.getTime() / 60000) * 60000) / 60000);
}

/** « 2026-11-12 » + « 14:00 » (heure de Paris) → instant UTC, passage heure d'été / d'hiver compris. */
export function parisToUtc(date: string, time: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let utc = wall - parisOffsetMinutes(new Date(wall)) * 60000;
  const check = parisOffsetMinutes(new Date(utc));
  if (wall - check * 60000 !== utc) utc = wall - check * 60000;
  return new Date(utc);
}

export const fmt = {
  day: new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: PARIS_TZ }),
  dayYear: new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: PARIS_TZ }),
  short: new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: PARIS_TZ }),
  time: new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: PARIS_TZ }),
  stamp: new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: PARIS_TZ }),
};

/** Majuscule à la première lettre seulement (« jeudi 5 novembre » → « Jeudi 5 novembre »). */
export function cap(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** « 14 h » ou « 14 h 30 », plus lisible que « 14:30 » pour tout le monde. */
export function frTime(d: Date): string {
  const [h, m] = fmt.time.format(d).split(":");
  return m === "00" ? `${Number(h)} h` : `${Number(h)} h ${m}`;
}

export function frDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

export function todayInParis(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: PARIS_TZ }).format(new Date());
}

export function excerpt(text: string, max = 110): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

/* ---------- Messagerie ---------- */

export type MessageView = {
  id: string;
  authorId: string | null;
  authorName: string;
  authorRole: "family" | "admin";
  text: string;
  createdAt: Date;
};

const MESSAGE_COLUMNS = `id, author_id as "authorId", author_name as "authorName", author_role as "authorRole", text, created_at as "createdAt"`;

export async function listMessages(dossierId: string, limit = 200): Promise<MessageView[]> {
  const rows = await query<MessageView>(
    `select ${MESSAGE_COLUMNS} from messages where dossier_id = $1 order by created_at desc limit $2`,
    [dossierId, limit],
  );
  return rows.reverse();
}

/** Messages écrits par les autres depuis la dernière lecture de cette personne. */
export async function unreadMessages(userId: string, dossierId: string): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `select count(*)::int as n from messages m
      where m.dossier_id = $1 and m.author_id is distinct from $2
        and m.created_at > coalesce(
          (select messages_read_at from read_states where dossier_id = $1 and user_id = $2), '-infinity'::timestamptz)`,
    [dossierId, userId],
  );
  return row?.n ?? 0;
}

export async function markMessagesRead(userId: string, dossierId: string): Promise<void> {
  await query(
    `insert into read_states (dossier_id, user_id, messages_read_at) values ($1, $2, now())
     on conflict (dossier_id, user_id) do update set messages_read_at = now()`,
    [dossierId, userId],
  );
}

/* ---------- Agenda ---------- */

export type AppointmentView = { id: string; startsAt: Date; durationMinutes: number; note: string };

const APPOINTMENT_COLUMNS = `id, starts_at as "startsAt", duration_minutes as "durationMinutes", note`;

/** Une visite reste « à venir » jusqu'à sa fin. */
export async function listAppointments(dossierId: string): Promise<{ upcoming: AppointmentView[]; past: AppointmentView[] }> {
  const all = await query<AppointmentView>(
    `select ${APPOINTMENT_COLUMNS} from appointments where dossier_id = $1 order by starts_at`,
    [dossierId],
  );
  const now = Date.now();
  const isOver = (a: AppointmentView) => a.startsAt.getTime() + a.durationMinutes * 60000 < now;
  return { upcoming: all.filter((a) => !isOver(a)), past: all.filter(isOver).reverse().slice(0, 12) };
}

export async function nextAppointment(dossierId: string): Promise<AppointmentView | null> {
  return queryOne<AppointmentView>(
    `select ${APPOINTMENT_COLUMNS} from appointments
      where dossier_id = $1 and starts_at + make_interval(mins => duration_minutes) >= now()
      order by starts_at limit 1`,
    [dossierId],
  );
}

/** « Jeudi 12 novembre à 14 h » (ou « jeudi… » en milieu de phrase). */
export function appointmentLabel(a: AppointmentView, capitalize = true): string {
  const day = fmt.day.format(a.startsAt);
  return `${capitalize ? day.charAt(0).toUpperCase() + day.slice(1) : day} à ${frTime(a.startsAt)}`;
}

/* ---------- Documents (PDF et images, stockés dans Postgres) ---------- */

export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;

/**
 * Clés stables (base de données). Depuis le passage en emploi direct (CESU), les familles ne reçoivent
 * ni devis ni facture de Céline : ces rubriques ne servent plus qu'aux ateliers des structures.
 */
export const DOCUMENT_CATEGORIES = {
  contrat: "Contrat de travail",
  devis: "Devis (ateliers)",
  facture: "Factures (ateliers)",
  attestation: "Documents CESU / Urssaf",
  autre: "Autres documents",
} as const;
export type DocumentCategory = keyof typeof DOCUMENT_CATEGORIES;

export type DocumentView = {
  id: string;
  title: string;
  category: DocumentCategory;
  contentType: string;
  length: number;
  uploadedAt: Date;
};

/**
 * PDF : vérifié par sa signature « %PDF- » et gardé tel quel.
 * Image : ré-encodée en JPEG (métadonnées effacées, 2400 px max).
 */
export async function storeDocument(input: {
  buffer: Buffer;
  contentType: string;
  dossierId: string;
  uploadedBy: string;
  title: string;
  category: DocumentCategory;
}): Promise<string> {
  let data = input.buffer;
  let contentType = input.contentType;
  if (contentType === "application/pdf") {
    if (data.subarray(0, 5).toString("latin1") !== "%PDF-") throw new Error("not-a-pdf");
  } else {
    data = await sharp(data, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer();
    contentType = "image/jpeg";
  }
  const row = await queryOne<{ id: string }>(
    `insert into files (dossier_id, uploaded_by, kind, content_type, title, category, size, data)
     values ($1, $2, 'document', $3, $4, $5, $6, $7) returning id`,
    [input.dossierId, input.uploadedBy, contentType, input.title, input.category, data.length, data],
  );
  return row!.id;
}

const DOCUMENT_COLUMNS = `id, title, category, content_type as "contentType", size as length, created_at as "uploadedAt"`;

export async function countDocuments(dossierId: string): Promise<number> {
  const row = await queryOne<{ n: number }>("select count(*)::int as n from files where dossier_id = $1 and kind = 'document'", [dossierId]);
  return row?.n ?? 0;
}

export async function listDocuments(dossierId: string): Promise<DocumentView[]> {
  return query<DocumentView>(
    `select ${DOCUMENT_COLUMNS} from files where dossier_id = $1 and kind = 'document' order by created_at desc`,
    [dossierId],
  );
}

export async function findDocument(id: string): Promise<(DocumentView & { dossierId: string }) | null> {
  if (!isValidId(id)) return null;
  return queryOne<DocumentView & { dossierId: string }>(
    `select ${DOCUMENT_COLUMNS}, dossier_id as "dossierId" from files where id = $1 and kind = 'document'`,
    [id],
  );
}

export async function readDocument(id: string): Promise<Buffer | null> {
  const row = await queryOne<{ data: Buffer }>("select data from files where id = $1 and kind = 'document'", [id]);
  return row?.data ?? null;
}

export async function deleteDocument(id: string): Promise<void> {
  await query("delete from files where id = $1 and kind = 'document'", [id]);
}

export function frSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

/* ---------- Album ---------- */

export type AlbumPhoto = { photoId: string; postId: string; date: Date };

/** Toutes les photos des visites, de la plus récente à la plus ancienne. */
export async function listAlbum(dossierId: string): Promise<AlbumPhoto[]> {
  const posts = await listPosts(dossierId, 500);
  return posts
    .filter((p) => p.kind === "visite")
    .flatMap((p) => p.photoIds.map((photoId) => ({ photoId, postId: p.id, date: p.visitDate ?? p.createdAt })));
}

/* ---------- Proches ---------- */

export type MemberView = { id: string; name: string; email: string };

export async function listMembers(dossierId: string): Promise<MemberView[]> {
  return query<MemberView>(
    "select u.id, u.name, u.email from memberships m join users u on u.id = m.user_id where m.dossier_id = $1 order by u.name",
    [dossierId],
  );
}

/* ---------- Cartes de l'accueil de l'espace ---------- */

function monthKey(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: PARIS_TZ, year: "numeric", month: "2-digit" }).format(d);
}

export type DossierCard = {
  id: string;
  name: string;
  unread: number;
  nextVisit: AppointmentView | null;
  lastPublication: Date | null;
  visitsThisMonth: number;
};

/** Ordre : messages non lus d'abord, puis la visite la plus proche, puis l'ordre alphabétique. */
export async function dossierCards(userId: string, dossiers: { id: string; name: string }[]): Promise<DossierCard[]> {
  const cards = await Promise.all(
    dossiers.map(async (d) => {
      const [unread, nextVisit, visits] = await Promise.all([
        unreadMessages(userId, d.id),
        nextAppointment(d.id),
        query<{ visitDate: Date | null; createdAt: Date }>(
          `select visit_date as "visitDate", created_at as "createdAt" from posts
            where dossier_id = $1 and kind = 'visite' order by created_at desc`,
          [d.id],
        ),
      ]);
      const last = visits[0];
      const nowKey = monthKey(new Date());
      return {
        ...d,
        unread,
        nextVisit,
        lastPublication: last ? (last.visitDate ?? last.createdAt) : null,
        visitsThisMonth: visits.filter((v) => monthKey(v.visitDate ?? v.createdAt) === nowKey).length,
      };
    }),
  );
  const soon = (c: DossierCard) => c.nextVisit?.startsAt.getTime() ?? Number.POSITIVE_INFINITY;
  return cards.sort(
    (a, b) => Number(b.unread > 0) - Number(a.unread > 0) || soon(a) - soon(b) || a.name.localeCompare(b.name, "fr"),
  );
}


/* ---------- Tableau de bord ---------- */

const monthShort = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: PARIS_TZ });

export type DashboardData = {
  visitsThisMonth: number;
  visitsTotal: number;
  unread: number;
  photos: number;
  nextVisit: AppointmentView | null;
  upcoming: AppointmentView[];
  recentVisits: { id: string; date: Date; text: string; coverPhotoId: string | null; photos: number }[];
  albumPreview: string[];
  recentMessages: MessageView[];
  /** Visites racontées sur les 6 derniers mois (le plus ancien d'abord). */
  visitsByMonth: { label: string; count: number; current: boolean }[];
  members: MemberView[];
};

export async function dashboardData(userId: string, dossierId: string): Promise<DashboardData> {
  const [posts, unread, agenda, messages, members] = await Promise.all([
    listPosts(dossierId, 500),
    unreadMessages(userId, dossierId),
    listAppointments(dossierId),
    listMessages(dossierId, 3),
    listMembers(dossierId),
  ]);
  const visits = posts.filter((p) => p.kind === "visite");
  const dateOf = (v: (typeof visits)[number]) => v.visitDate ?? v.createdAt;
  const nowKey = monthKey(new Date());

  const months: { key: string; label: string; count: number; current: boolean }[] = [];
  const cursor = new Date();
  cursor.setUTCDate(15);
  for (let i = 5; i >= 0; i--) {
    const d = new Date(cursor);
    d.setUTCMonth(cursor.getUTCMonth() - i);
    const key = monthKey(d);
    months.push({ key, label: monthShort.format(d).replace(".", ""), count: 0, current: key === nowKey });
  }
  for (const v of visits) {
    const m = months.find((x) => x.key === monthKey(dateOf(v)));
    if (m) m.count += 1;
  }

  const album = visits.flatMap((v) => v.photoIds);
  return {
    visitsThisMonth: visits.filter((v) => monthKey(dateOf(v)) === nowKey).length,
    visitsTotal: visits.length,
    unread,
    photos: album.length,
    nextVisit: agenda.upcoming[0] ?? null,
    upcoming: agenda.upcoming.slice(0, 3),
    recentVisits: visits.slice(0, 3).map((v) => ({
      id: v.id,
      date: dateOf(v),
      text: v.text,
      coverPhotoId: v.photoIds[0] ?? null,
      photos: v.photoIds.length,
    })),
    albumPreview: album.slice(0, 5),
    recentMessages: messages.reverse(),
    visitsByMonth: months.map(({ label, count, current }) => ({ label, count, current })),
    members,
  };
}

/** « Aujourd'hui », « Demain » ou « À venir » pour une visite prévue. */
export function appointmentStatus(a: AppointmentView): { label: string; tone: "rose" | "jaune" | "sauge" } {
  const day = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: PARIS_TZ }).format(d);
  const today = day(new Date());
  const tomorrow = day(new Date(Date.now() + 86400000));
  const at = day(a.startsAt);
  if (at === today) return { label: "Aujourd’hui", tone: "rose" };
  if (at === tomorrow) return { label: "Demain", tone: "jaune" };
  return { label: "À venir", tone: "sauge" };
}

/* ---------- Notifications (cloche) ---------- */

export type NotificationItem = {
  kind: "visite" | "message" | "document" | "agenda";
  label: string;
  detail: string;
  date: Date;
  href: string;
};

/** Nouveautés écrites par les autres depuis la dernière ouverture de la cloche. */
export async function notificationsFor(
  user: { id: string; role: "family" | "admin" },
  dossierId: string,
): Promise<{ count: number; items: NotificationItem[] }> {
  const userId = user.id;
  const isAdminUser = user.role === "admin";
  const base = `/compte/dossier/${dossierId}`;
  // « Depuis la dernière ouverture de la cloche » : comparé dans la base, avec une seule horloge.
  const isNew = `created_at > coalesce((select seen_at from read_states where dossier_id = $1 and user_id = $2), '-infinity'::timestamptz)`;
  const params = [dossierId, userId];

  const [visits, messages, docs, appointments] = await Promise.all([
    query<{ id: string; visitDate: Date | null; createdAt: Date }>(
      `select id, visit_date as "visitDate", created_at as "createdAt" from posts
        where dossier_id = $1 and kind = 'visite' and author_id is distinct from $2 and ${isNew}
        order by created_at desc limit 20`,
      params,
    ),
    query<MessageView>(
      `select ${MESSAGE_COLUMNS} from messages
        where dossier_id = $1 and author_id is distinct from $2 and ${isNew}
        order by created_at desc limit 20`,
      params,
    ),
    query<DocumentView>(
      `select ${DOCUMENT_COLUMNS} from files
        where dossier_id = $1 and kind = 'document' and uploaded_by is distinct from $2 and ${isNew}
        order by created_at desc limit 20`,
      params,
    ),
    query<AppointmentView & { createdAt: Date }>(
      `select ${APPOINTMENT_COLUMNS}, created_at as "createdAt" from appointments
        where dossier_id = $1 and starts_at > now() and ${isNew}
        order by created_at desc limit 20`,
      params,
    ),
  ]);

  const items: NotificationItem[] = [
    ...visits.map((v) => ({
      kind: "visite" as const,
      label: "Nouvelle visite racontée",
      detail: cap(fmt.day.format(v.visitDate ?? v.createdAt)),
      date: v.createdAt,
      href: `${base}/carnet/${v.id}`,
    })),
    ...messages.map((m) => ({
      kind: "message" as const,
      label: `Message de ${m.authorName.split(" ")[0]}`,
      detail: excerpt(m.text, 70),
      date: m.createdAt,
      href: `${base}/messages`,
    })),
    ...docs.map((d) => ({
      kind: "document" as const,
      label: "Nouveau document",
      detail: d.title || "Document",
      date: d.uploadedAt,
      href: `${base}/documents`,
    })),
    // Les visites de l'agenda sont saisies par Céline : ce n'est une nouveauté que pour les proches.
    ...(isAdminUser ? [] : appointments).map((a) => ({
      kind: "agenda" as const,
      label: "Visite ajoutée à l’agenda",
      detail: appointmentLabel(a),
      date: a.createdAt,
      href: `${base}/agenda`,
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  return { count: items.length, items: items.slice(0, 8) };
}

export async function markNotificationsSeen(userId: string, dossierId: string): Promise<void> {
  await query(
    `insert into read_states (dossier_id, user_id, seen_at) values ($1, $2, now())
     on conflict (dossier_id, user_id) do update set seen_at = now()`,
    [dossierId, userId],
  );
}
