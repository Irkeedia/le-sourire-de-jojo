/**
 * Test de bout en bout de l'espace familles, contre le serveur de PRODUCTION (CSP et règles actives)
 * et un Postgres temporaire. À lancer après `npm run build` :
 *
 *   npm run build && npm run test:familles
 *
 * Joue Céline (admin) et deux familles, et vérifie surtout le cloisonnement entre dossiers.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { startLocalPostgres } from "./local-postgres.mjs";
import sharp from "sharp";

const PORT = 4330;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_EMAIL = "celine@test.local";

let failures = 0;
function check(label, condition, detail = "") {
  if (condition) console.log(`  ✓ ${label}`);
  else {
    failures++;
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

/** Un « navigateur » minimal avec son propre cookie de session. */
function actor() {
  let cookie = "";
  async function request(path, { method = "GET", json, body, headers = {}, origin = BASE } = {}) {
    const h = { ...headers };
    if (cookie) h.cookie = cookie;
    if (method !== "GET") h.origin = origin;
    if (json === undefined && method === "DELETE") json = {};
    if (json !== undefined) {
      h["content-type"] = "application/json";
      body = JSON.stringify(json);
    }
    const res = await fetch(BASE + path, { method, headers: h, body, redirect: "manual" });
    const set = res.headers.get("set-cookie");
    const m = set && /sdcj_session=([^;]*)/.exec(set);
    if (m) cookie = m[1] ? `sdcj_session=${m[1]}` : "";
    return res;
  }
  return { request, data: async (res) => res.json().catch(() => ({})) };
}

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(BASE + "/");
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error("Le serveur n'a pas démarré.");
}

const tmp = mkdtempSync(join(tmpdir(), "jojo-pg-"));
const postgres = await startLocalPostgres({ dataDir: join(tmp, "data"), port: 5438, persistent: false });
const server = spawn("node", ["dist/server/entry.mjs"], {
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    PORT: String(PORT),
    DATABASE_URL: postgres.url,
    ADMIN_EMAIL,
    AUTH_RATE_LIMIT: "1000",
    AUDIENCE_SINCE: "2020-01-01",
  },
  stdio: ["ignore", "ignore", "inherit"],
});

try {
  await waitForServer();
  const db = new pg.Client({ connectionString: postgres.url });
  await db.connect();
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];

  const celine = actor();
  const familleA = actor();
  const familleB = actor();
  const intrus = actor();
  const pwd = "MotDePasse1";

  console.log("\nComptes et invitations");
  let r = await intrus.request("/api/auth/register", { method: "POST", json: { name: "Intrus", email: "intrus@test.local", password: pwd } });
  check("inscription sans invitation refusée", r.status === 403, `statut ${r.status}`);

  r = await celine.request("/api/auth/register", { method: "POST", json: { name: "Céline Meunier", email: ADMIN_EMAIL, password: pwd } });
  check("Céline crée son compte sans invitation (admin)", r.ok && (await celine.data(r)).user?.role === "admin", `statut ${r.status}`);

  r = await celine.request("/api/dossiers", { method: "POST", json: { name: "Monsieur Robert" } });
  const dossierA = (await celine.data(r)).dossier?.id;
  r = await celine.request("/api/dossiers", { method: "POST", json: { name: "Madame Jaline" } });
  const dossierB = (await celine.data(r)).dossier?.id;
  check("Céline crée deux dossiers", Boolean(dossierA && dossierB));

  r = await celine.request("/api/dossiers", { method: "POST", json: { name: "Piratage" }, origin: "https://site-malveillant.example" });
  check("requête venant d'un autre site refusée", r.status === 403, `statut ${r.status}`);

  const tokenOf = async (dossierId, label) => {
    const res = await celine.request(`/api/dossiers/${dossierId}/invitations`, { method: "POST", json: { label } });
    const link = (await celine.data(res)).link ?? "";
    if (process.env.PUBLIC_SITE_URL) check(`le lien d'invitation « ${label} » porte l'adresse du site`, link.startsWith(process.env.PUBLIC_SITE_URL + "/"), link.split("?")[0]);
    return new URL(link).searchParams.get("invitation");
  };
  const tokenA = await tokenOf(dossierA, "son fils Paul");
  const tokenB = await tokenOf(dossierB, "sa fille Anne");

  r = await familleA.request("/api/auth/register", { method: "POST", json: { name: "Paul Robert", email: "paul@test.local", password: pwd, invitation: tokenA } });
  check("le proche A s'inscrit avec son invitation", r.ok, `statut ${r.status}`);
  r = await intrus.request("/api/auth/register", { method: "POST", json: { name: "Intrus", email: "intrus@test.local", password: pwd, invitation: tokenA } });
  check("invitation déjà utilisée refusée", r.status === 403, `statut ${r.status}`);
  r = await familleB.request("/api/auth/register", { method: "POST", json: { name: "Anne Jaline", email: "anne@test.local", password: pwd, invitation: tokenB } });
  check("le proche B s'inscrit avec son invitation", r.ok, `statut ${r.status}`);

  const tokenExpired = await tokenOf(dossierA, "cousin");
  await db.query("update invitations set expires_at = now() - interval '1 second' where label = 'cousin'");
  r = await intrus.request("/api/auth/register", { method: "POST", json: { name: "Intrus", email: "intrus@test.local", password: pwd, invitation: tokenExpired } });
  check("invitation expirée refusée", r.status === 403, `statut ${r.status}`);

  console.log("\nPhotos");
  const withExif = await sharp({ create: { width: 2400, height: 1800, channels: 3, background: "#e9c46a" } })
    .withExif({ IFD0: { Artist: "TEST-METADONNEES", Make: "TelephoneTest" } })
    .jpeg()
    .toBuffer();
  check("(photo de test : contient bien des métadonnées)", Boolean((await sharp(withExif).metadata()).exif));

  r = await celine.request(`/api/dossiers/${dossierA}/photos`, { method: "POST", body: withExif, headers: { "content-type": "image/jpeg" } });
  const photoA = (await celine.data(r)).id;
  check("Céline envoie une photo dans le dossier A", r.status === 201 && Boolean(photoA), `statut ${r.status}`);

  r = await celine.request(`/api/dossiers/${dossierA}/photos`, { method: "POST", body: Buffer.from("pas une image"), headers: { "content-type": "image/jpeg" } });
  check("un faux fichier image est refusé", r.status === 422, `statut ${r.status}`);

  r = await familleA.request(`/api/dossiers/${dossierA}/photos`, { method: "POST", body: withExif, headers: { "content-type": "image/jpeg" } });
  check("un proche ne peut pas envoyer de photo", r.status === 403, `statut ${r.status}`);

  r = await celine.request(`/api/dossiers/${dossierA}/posts`, { method: "POST", json: { text: "Belle partie de cartes avec Monsieur Robert.", photoIds: [photoA], visitDate: "2026-11-08" } });
  const visiteA = (await celine.data(r)).id;
  check("Céline publie une visite avec photo", r.status === 201, `statut ${r.status}`);

  r = await celine.request(`/api/dossiers/${dossierB}/posts`, { method: "POST", json: { text: "", photoIds: [photoA] } });
  check("une photo du dossier A ne peut pas être publiée dans B", r.status === 422, `statut ${r.status}`);

  r = await familleA.request(`/api/photos/${photoA}`);
  const served = Buffer.from(await r.arrayBuffer());
  const meta = served.length ? await sharp(served).metadata() : {};
  check("le proche A voit la photo (WebP)", r.ok && meta.format === "webp", `statut ${r.status}`);
  check("métadonnées de la photo effacées", r.ok && !meta.exif, meta.exif ? "EXIF encore présent" : "");
  check("photo réduite à 1600 px maximum", (meta.width ?? 9999) <= 1600, `largeur ${meta.width}`);
  check("cache privé uniquement", (r.headers.get("cache-control") ?? "").includes("private"));

  r = await familleB.request(`/api/photos/${photoA}`);
  check("le proche B ne voit PAS la photo du dossier A", r.status === 404, `statut ${r.status}`);
  r = await intrus.request(`/api/photos/${photoA}`);
  check("un visiteur non connecté ne voit pas la photo", r.status === 404, `statut ${r.status}`);

  console.log("\nCloisonnement des dossiers");
  r = await familleA.request(`/compte/dossier/${dossierA}`);
  const pageA = await r.text();
  check("le proche A lit le fil de son dossier", r.ok && pageA.includes("Belle partie de cartes"), `statut ${r.status}`);
  r = await familleA.request(`/compte/dossier/${dossierB}`);
  check("le proche A ne peut pas ouvrir le dossier B", r.status === 302 && r.headers.get("location") === "/compte", `statut ${r.status}`);
  r = await intrus.request(`/compte/dossier/${dossierA}`);
  check("un visiteur non connecté est renvoyé vers la connexion", r.status === 302 && (r.headers.get("location") ?? "").startsWith("/compte/connexion"));

  r = await familleA.request(`/api/dossiers/${dossierB}/messages`, { method: "POST", json: { text: "Je m'invite" } });
  check("le proche A ne peut pas écrire dans le dossier B", r.status === 404, `statut ${r.status}`);
  r = await familleA.request(`/api/dossiers/${dossierA}/messages`, { method: "POST", json: { text: "Merci Céline !" } });
  const messageA = (await familleA.data(r)).id;
  check("le proche A écrit à Céline dans son dossier", r.status === 201, `statut ${r.status}`);
  r = await familleA.request(`/api/dossiers/${dossierA}/invitations`, { method: "POST", json: { label: "un ami" } });
  check("un proche ne peut pas créer d'invitation", r.status === 403, `statut ${r.status}`);
  r = await familleA.request("/api/dossiers", { method: "POST", json: { name: "Mon dossier" } });
  check("un proche ne peut pas créer de dossier", r.status === 403, `statut ${r.status}`);
  r = await familleA.request(`/api/posts/${visiteA}`, { method: "DELETE" });
  check("un proche ne peut pas supprimer la visite de Céline", r.status === 403, `statut ${r.status}`);
  r = await familleB.request(`/api/messages/${messageA}`, { method: "DELETE" });
  check("le proche B ne peut pas supprimer un message du dossier A", r.status === 404, `statut ${r.status}`);
  r = await familleA.request(`/api/messages/${messageA}`, { method: "DELETE" });
  check("le proche A supprime son propre message", r.ok, `statut ${r.status}`);

  r = await familleB.request("/compte");
  check("le proche B (un seul dossier) arrive directement sur son dossier", r.status === 302 && r.headers.get("location") === `/compte/dossier/${dossierB}`);

  console.log("\nCarnet, album et pages de visite");
  r = await familleA.request(`/compte/dossier/${dossierA}/carnet/${visiteA}`);
  check("le proche A ouvre la page de la visite", r.ok && (await r.text()).includes("Belle partie de cartes"), `statut ${r.status}`);
  r = await familleB.request(`/compte/dossier/${dossierB}/carnet/${visiteA}`);
  const leak = await r.text();
  check("la visite du dossier A est introuvable depuis le dossier B", r.status === 302 && !leak.includes("Belle partie"), `statut ${r.status}`);
  r = await familleB.request(`/compte/dossier/${dossierA}/carnet/${visiteA}`);
  check("le proche B ne peut pas ouvrir une visite du dossier A", r.status === 302 && r.headers.get("location") === "/compte", `statut ${r.status}`);
  r = await familleA.request(`/compte/dossier/${dossierA}/album`);
  check("l'album du dossier A montre ses photos", r.ok && (await r.text()).includes(photoA), `statut ${r.status}`);
  r = await familleB.request(`/compte/dossier/${dossierA}/album`);
  check("le proche B ne peut pas ouvrir l'album du dossier A", r.status === 302, `statut ${r.status}`);
  r = await familleA.request(`/compte/dossier/${dossierA}/carnet/nouvelle`);
  check("un proche n'a pas accès au formulaire de publication", r.status === 302, `statut ${r.status}`);
  r = await familleA.request(`/api/dossiers/${dossierA}/posts`, { method: "POST", json: { text: "Je publie une visite" } });
  check("un proche ne peut pas publier de visite", r.status === 403, `statut ${r.status}`);

  console.log("\nMessagerie et non-lus");
  r = await familleA.request(`/api/dossiers/${dossierA}/messages`, { method: "POST", json: { text: "Papa a adoré la belote." } });
  const messageA2 = (await familleA.data(r)).id;
  check("le proche A écrit un nouveau message", r.status === 201, `statut ${r.status}`);
  r = await celine.request("/compte");
  check("Céline voit « 1 message non lu » sur la carte du dossier A", r.ok && (await r.text()).includes("1 message non lu"), `statut ${r.status}`);
  r = await celine.request(`/compte/dossier/${dossierA}`);
  check("la tuile Messagerie de Céline affiche la pastille non lu", (await r.text()).includes("1 message non lu"));
  r = await celine.request(`/compte/dossier/${dossierA}/messages`);
  const convA = await r.text();
  check("Céline lit la conversation", r.ok && convA.includes("Papa a adoré la belote."), `statut ${r.status}`);
  r = await celine.request(`/compte/dossier/${dossierA}`);
  const dashAfter = await r.text();
  check("après lecture, la pastille disparaît", r.ok && dashAfter.includes("Messagerie") && !dashAfter.includes("message non lu"), `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}/messages`, { method: "POST", json: { text: "Je passe jeudi à 14 h." } });
  const messageCeline = (await celine.data(r)).id;
  check("Céline répond", r.status === 201, `statut ${r.status}`);
  r = await familleA.request(`/compte/dossier/${dossierA}`);
  check("le proche A voit la pastille « 1 message non lu »", (await r.text()).includes("1 message non lu"));
  r = await familleA.request(`/api/messages/${messageCeline}`, { method: "DELETE" });
  check("un proche ne peut pas supprimer le message de Céline", r.status === 403, `statut ${r.status}`);
  r = await familleB.request(`/compte/dossier/${dossierA}/messages`);
  check("le proche B ne peut pas lire la messagerie du dossier A", r.status === 302, `statut ${r.status}`);
  r = await familleB.request(`/compte/dossier/${dossierB}/messages`);
  const convB = await r.text();
  check("la messagerie du dossier B ne contient rien du dossier A", r.ok && !convB.includes("belote") && !convB.includes("jeudi à 14 h"));
  r = await familleA.request(`/api/dossiers/${dossierA}/messages`, { method: "POST", json: { text: "   " } });
  check("un message vide est refusé", r.status === 422, `statut ${r.status}`);
  void messageA2;

  console.log("\nCloche des nouveautés");
  r = await familleA.request(`/compte/dossier/${dossierA}`);
  const dashNotif = await r.text();
  check("la cloche du proche A annonce des nouveautés", /aria-label="Nouveautés : \d+"/.test(dashNotif) && dashNotif.includes("Message de Céline"));
  r = await familleB.request(`/api/dossiers/${dossierA}/seen`, { method: "POST", json: {} });
  check("le proche B ne peut pas marquer les nouveautés du dossier A", r.status === 404, `statut ${r.status}`);
  r = await familleB.request(`/compte/dossier/${dossierB}`);
  check("la cloche du dossier B ne montre rien du dossier A", !(await r.text()).includes("Je passe jeudi"));
  r = await familleA.request(`/api/dossiers/${dossierA}/seen`, { method: "POST", json: {} });
  check("le proche A ouvre la cloche (nouveautés vues)", r.ok, `statut ${r.status}`);
  r = await familleA.request(`/compte/dossier/${dossierA}`);
  check("après ouverture, la cloche n'a plus de pastille", r.ok && (await r.text()).includes('aria-label="Nouveautés"'));
  r = await celine.request(`/api/dossiers/${dossierA}/messages`, { method: "POST", json: { text: "Petit rappel : apportez les photos de famille." } });
  r = await familleA.request(`/compte/dossier/${dossierA}`);
  check("un nouveau message refait apparaître la pastille", /aria-label="Nouveautés : 1"/.test(await r.text()));

  console.log("\nAgenda des visites");
  const tomorrow = new Date(Date.now() + 24 * 3600000).toISOString().slice(0, 10);
  r = await celine.request(`/api/dossiers/${dossierA}/appointments`, { method: "POST", json: { date: tomorrow, time: "14:00", durationMinutes: 120, note: "Promenade au parc" } });
  const apptA = (await celine.data(r)).id;
  check("Céline ajoute une visite à l'agenda", r.status === 201, `statut ${r.status}`);
  r = await familleA.request(`/compte/dossier/${dossierA}`);
  const dashA = await r.text();
  check("le proche A voit « Prochaine visite … à 14 h » sur son tableau de bord", dashA.includes("Prochaine visite") && dashA.includes("à 14 h"));
  r = await familleA.request(`/api/dossiers/${dossierA}/appointments`, { method: "POST", json: { date: tomorrow, time: "10:00", durationMinutes: 60 } });
  check("un proche ne peut pas ajouter de visite", r.status === 403, `statut ${r.status}`);
  r = await familleA.request(`/api/appointments/${apptA}`, { method: "DELETE" });
  check("un proche ne peut pas retirer une visite", r.status === 403, `statut ${r.status}`);
  r = await familleB.request(`/compte/dossier/${dossierA}/agenda`);
  check("le proche B ne peut pas voir l'agenda du dossier A", r.status === 302, `statut ${r.status}`);
  r = await familleB.request(`/compte/dossier/${dossierB}`);
  const dashB = await r.text();
  check("le tableau de bord du dossier B n'affiche pas la visite du dossier A", r.ok && dashB.includes("Prochaines visites") && !dashB.includes("Promenade au parc"), `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}/appointments`, { method: "POST", json: { date: tomorrow, time: "25:00", durationMinutes: 60 } });
  check("une heure invalide est refusée", r.status === 422, `statut ${r.status}`);
  await celine.request(`/api/dossiers/${dossierA}/appointments`, { method: "POST", json: { date: "2027-07-15", time: "14:00", durationMinutes: 60, note: "été" } });
  await celine.request(`/api/dossiers/${dossierA}/appointments`, { method: "POST", json: { date: "2027-01-15", time: "14:00", durationMinutes: 60, note: "hiver" } });
  const ete = await one(`select starts_at as "startsAt" from appointments where note = $1`, ["été"]);
  const hiver = await one(`select starts_at as "startsAt" from appointments where note = $1`, ["hiver"]);
  check("14 h l'été à Paris = 12 h UTC", ete?.startsAt.toISOString() === "2027-07-15T12:00:00.000Z", ete?.startsAt.toISOString());
  check("14 h l'hiver à Paris = 13 h UTC", hiver?.startsAt.toISOString() === "2027-01-15T13:00:00.000Z", hiver?.startsAt.toISOString());
  r = await celine.request(`/api/appointments/${apptA}`, { method: "DELETE" });
  check("Céline retire une visite de l'agenda", r.ok, `statut ${r.status}`);

  console.log("\nDocuments");
  const pdf = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n");
  const docHeaders = (title, category = "facture", type = "application/pdf") => ({
    "content-type": type,
    "x-document-title": encodeURIComponent(title),
    "x-document-category": category,
  });
  r = await celine.request(`/api/dossiers/${dossierA}/documents`, { method: "POST", body: pdf, headers: docHeaders("Facture d’octobre") });
  const docA = (await celine.data(r)).id;
  check("Céline dépose une facture PDF", r.status === 201 && Boolean(docA), `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}/documents`, { method: "POST", body: Buffer.from("<html>pas un pdf</html>"), headers: docHeaders("Faux PDF") });
  check("un faux PDF est refusé", r.status === 422, `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}/documents`, { method: "POST", body: Buffer.from("<script>"), headers: docHeaders("Page web", "autre", "text/html") });
  check("un fichier HTML est refusé", r.status === 415, `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}/documents`, { method: "POST", body: pdf, headers: docHeaders("Piratage"), origin: "https://site-malveillant.example" });
  check("dépôt de document depuis un autre site refusé", r.status === 403, `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}/documents`, { method: "POST", body: withExif, headers: docHeaders("Devis signé", "devis", "image/jpeg") });
  const docImage = (await celine.data(r)).id;
  check("Céline dépose un document photo", r.status === 201, `statut ${r.status}`);
  r = await familleA.request(`/api/documents/${docImage}`);
  const docImgMeta = await sharp(Buffer.from(await r.arrayBuffer())).metadata();
  check("le document photo est servi sans métadonnées", r.ok && docImgMeta.format === "jpeg" && !docImgMeta.exif);
  r = await familleA.request(`/api/documents/${docA}?telecharger`);
  const pdfBack = Buffer.from(await r.arrayBuffer());
  check(
    "le proche A télécharge la facture",
    r.ok && r.headers.get("content-type") === "application/pdf" && (r.headers.get("content-disposition") ?? "").startsWith("attachment") && pdfBack.equals(pdf),
    `statut ${r.status}`,
  );
  r = await familleB.request(`/api/documents/${docA}`);
  check("le proche B ne peut PAS télécharger la facture du dossier A", r.status === 404, `statut ${r.status}`);
  r = await intrus.request(`/api/documents/${docA}`);
  check("un visiteur non connecté ne peut pas télécharger", r.status === 404, `statut ${r.status}`);
  r = await familleB.request(`/compte/dossier/${dossierA}/documents`);
  check("le proche B ne peut pas ouvrir les documents du dossier A", r.status === 302, `statut ${r.status}`);
  r = await familleB.request(`/compte/dossier/${dossierB}/documents`);
  check("les documents du dossier B ne listent rien du dossier A", !(await r.text()).includes("Facture d’octobre"));
  r = await familleA.request(`/api/dossiers/${dossierA}/documents`, { method: "POST", body: pdf, headers: docHeaders("Mon document") });
  check("un proche ne peut pas déposer de document", r.status === 403, `statut ${r.status}`);
  r = await familleA.request(`/api/documents/${docA}`, { method: "DELETE" });
  check("un proche ne peut pas supprimer de document", r.status === 403, `statut ${r.status}`);
  r = await celine.request(`/api/documents/${docA}`, { method: "DELETE" });
  check("Céline supprime la facture", r.ok, `statut ${r.status}`);
  r = await familleA.request(`/api/documents/${docA}`);
  check("la facture supprimée n'est plus téléchargeable", r.status === 404, `statut ${r.status}`);

  console.log("\nSécurité des pages (CSP)");
  // Tout script doit être un fichier (src) ou porter le nonce : la CSP de production bloque le reste.
  const inlineScripts = (html) =>
    [...html.matchAll(/<script\b([^>]*)>/g)].filter(([, attrs]) => !/\bsrc=|\bnonce=|ld\+json/.test(attrs)).length;
  const pages = ["", "/carnet", `/carnet/${visiteA}`, "/carnet/nouvelle", "/messages", "/album", "/agenda", "/documents", "/proches", "/reglages"];
  let badPages = [];
  for (const page of pages) {
    const res = await celine.request(`/compte/dossier/${dossierA}${page}`);
    const html = await res.text();
    if (!res.ok || inlineScripts(html) > 0) badPages.push(`${page || "/"} (${res.status})`);
  }
  for (const page of ["/compte", "/compte/mon-compte"]) {
    const html = await (await celine.request(page)).text();
    if (inlineScripts(html) > 0) badPages.push(page);
  }
  for (const page of ["/compte/connexion", "/compte/inscription", "/compte/mot-de-passe-oublie", "/compte/reinitialiser?jeton=x"]) {
    const res = await intrus.request(page);
    const html = await res.text();
    if (!res.ok || inlineScripts(html) > 0) badPages.push(`${page} (${res.status})`);
  }
  check("aucun script intégré sans nonce dans les 16 pages de l'espace", badPages.length === 0, badPages.join(", "));
  const csp = (await celine.request(`/compte/dossier/${dossierA}`)).headers.get("content-security-policy") ?? "";
  check("la CSP de production est bien envoyée", csp.includes("script-src 'self' 'nonce-"));

  console.log("\nMot de passe oublié et réinitialisation");
  r = await intrus.request("/api/auth/forgot", { method: "POST", json: { email: "paul@test.local" } });
  const forgotKnown = await intrus.data(r);
  r = await intrus.request("/api/auth/forgot", { method: "POST", json: { email: "personne@test.local" } });
  const forgotUnknown = await intrus.data(r);
  check("même réponse que le compte existe ou non", JSON.stringify(forgotKnown) === JSON.stringify(forgotUnknown) && forgotKnown.ok === true);
  check("sans e-mail configuré, la page invite à contacter Céline", forgotKnown.emailEnabled === false);
  r = await intrus.request("/api/auth/forgot", { method: "POST", json: { email: "paul@test.local" }, origin: "https://site-malveillant.example" });
  check("demande venant d'un autre site refusée", r.status === 403, `statut ${r.status}`);

  const paul = await one("select id from users where email = $1", ["paul@test.local"]);
  const anne = await one("select id from users where email = $1", ["anne@test.local"]);
  r = await familleA.request(`/api/dossiers/${dossierA}/members/${anne.id}/reset`, { method: "POST", json: {} });
  check("un proche ne peut pas créer de lien de mot de passe", r.status === 403, `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}/members/${anne.id}/reset`, { method: "POST", json: {} });
  check("Céline ne peut pas créer de lien pour un proche d'un autre dossier", r.status === 404, `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}/members/${paul.id}/reset`, { method: "POST", json: {} });
  const resetUrl = new URL((await celine.data(r)).link ?? "http://x/");
  const resetToken = resetUrl.searchParams.get("jeton");
  check("Céline crée un lien de mot de passe pour Paul", r.status === 201 && resetUrl.pathname === "/compte/reinitialiser" && Boolean(resetToken));
  r = await intrus.request(`/compte/reinitialiser?jeton=${encodeURIComponent(resetToken)}`);
  check("la page du lien salue Paul", r.ok && (await r.text()).includes("Bonjour Paul"), `statut ${r.status}`);
  r = await intrus.request("/api/auth/reset", { method: "POST", json: { token: resetToken, password: "court" } });
  check("un mot de passe trop faible est refusé", r.status === 422, `statut ${r.status}`);
  const pauloAvant = actor();
  await pauloAvant.request("/api/auth/login", { method: "POST", json: { email: "paul@test.local", password: pwd } });
  const nouveau = actor();
  r = await nouveau.request("/api/auth/reset", { method: "POST", json: { token: resetToken, password: "NouveauMot2" } });
  check("Paul choisit un nouveau mot de passe avec le lien", r.ok, `statut ${r.status}`);
  r = await nouveau.request(`/compte/dossier/${dossierA}`);
  check("… et se retrouve connecté", r.ok, `statut ${r.status}`);
  r = await intrus.request("/api/auth/reset", { method: "POST", json: { token: resetToken, password: "EncoreUn3" } });
  check("le lien ne sert qu'une fois", r.status === 410, `statut ${r.status}`);
  r = await pauloAvant.request(`/compte/dossier/${dossierA}`);
  check("les anciennes sessions de Paul sont fermées", r.status === 302, `statut ${r.status}`);
  r = await intrus.request("/api/auth/login", { method: "POST", json: { email: "paul@test.local", password: pwd } });
  check("l'ancien mot de passe ne marche plus", r.status === 401, `statut ${r.status}`);
  await familleA.request("/api/auth/login", { method: "POST", json: { email: "paul@test.local", password: "NouveauMot2" } });

  const expired = await celine.request(`/api/dossiers/${dossierA}/members/${paul.id}/reset`, { method: "POST", json: {} });
  const expiredToken = new URL((await celine.data(expired)).link).searchParams.get("jeton");
  await db.query("update password_resets set expires_at = now() - interval '1 second' where used_at is null");
  r = await intrus.request("/api/auth/reset", { method: "POST", json: { token: expiredToken, password: "EncoreUn3" } });
  check("un lien de plus d'une heure est refusé", r.status === 410, `statut ${r.status}`);

  r = await familleA.request("/api/auth/password", { method: "POST", json: { current: "mauvais", password: "Changement4" } });
  check("changer de mot de passe exige l'actuel", r.status === 403, `statut ${r.status}`);
  r = await familleA.request("/api/auth/password", { method: "POST", json: { current: "NouveauMot2", password: "Changement4" } });
  check("Paul change son mot de passe depuis Mon compte", r.ok, `statut ${r.status}`);
  r = await intrus.request("/api/auth/password", { method: "POST", json: { current: "x", password: "Changement4" } });
  check("un visiteur non connecté ne peut pas changer de mot de passe", r.status === 401, `statut ${r.status}`);

  console.log("\nCompte existant invité dans un second dossier");
  const tokenA2 = await tokenOf(dossierA, "sa fille Anne");
  r = await familleB.request(`/compte?invitation=${encodeURIComponent(tokenA2)}`);
  const accueilB = await r.text();
  check("Anne (déjà inscrite) accepte l'invitation au dossier A", r.ok && accueilB.includes("Monsieur Robert"), `statut ${r.status}`);
  r = await familleB.request(`/compte/dossier/${dossierA}`);
  check("Anne voit maintenant le dossier A", r.ok, `statut ${r.status}`);

  console.log("\nRetrait d'accès et suppression");
  const pauls = await one("select id from users where email = $1", ["paul@test.local"]);
  r = await celine.request(`/api/dossiers/${dossierA}/members/${pauls.id}`, { method: "DELETE" });
  check("Céline retire l'accès de Paul", r.ok, `statut ${r.status}`);
  r = await familleA.request(`/compte/dossier/${dossierA}`);
  check("Paul ne voit plus le dossier A", r.status === 302, `statut ${r.status}`);

  r = await celine.request(`/api/posts/${visiteA}`, { method: "DELETE" });
  check("Céline supprime la visite", r.ok, `statut ${r.status}`);
  r = await celine.request(`/api/photos/${photoA}`);
  check("la photo de la visite supprimée n'existe plus", r.status === 404, `statut ${r.status}`);

  console.log("\nBase Postgres");
  const resteFichiers = await one("select count(*)::int as n from files where id = $1", [photoA]);
  check("les octets de la photo supprimée ont quitté la base", resteFichiers.n === 0);
  r = await celine.request("/api/photos/pas-un-identifiant");
  check("un identifiant mal formé répond 404, sans erreur serveur", r.status === 404, `statut ${r.status}`);
  r = await celine.request(`/compte/dossier/${"a".repeat(24)}`);
  check("un ancien identifiant (24 caractères) est refusé proprement", r.status === 302, `statut ${r.status}`);
  r = await celine.request("/api/messages/' or 1=1 --", { method: "DELETE" });
  check("une tentative d'injection SQL répond 404", r.status === 404, `statut ${r.status}`);
  const piege = "L'été, \"Robert\"; drop table messages; -- 👵 œuf";
  r = await celine.request(`/api/dossiers/${dossierA}/messages`, { method: "POST", json: { text: piege } });
  const relu = await one("select text from messages where text = $1", [piege]);
  check("accents, guillemets, emoji et SQL sont gardés tels quels", r.status === 201 && relu?.text === piege);
  const jetonX2 = await tokenOf(dossierA, "double clic");
  const duo = await Promise.all(
    [actor(), actor()].map((a, i) =>
      a.request("/api/auth/register", { method: "POST", json: { name: `Duo ${i}`, email: `duo${i}@test.local`, password: "MotDePasse1", invitation: jetonX2 } }),
    ),
  );
  const liens = await one("select count(*)::int as n from memberships m join users u on u.id = m.user_id where u.email like 'duo%'");
  check("le perdant du double clic n'a pas de compte vide", (await one("select count(*)::int as n from users where email like 'duo%'")).n === 1);
  check("une invitation utilisée deux fois en même temps ne donne qu'un accès", liens.n === 1, `${liens.n} accès, statuts ${duo.map((x) => x.status)}`);
  await db.query("select pg_terminate_backend(pid) from pg_stat_activity where pid <> pg_backend_pid() and datname = current_database()");
  await new Promise((res) => setTimeout(res, 500));
  r = await celine.request("/compte");
  check("le site survit à une coupure des connexions (mise en veille de la base)", r.ok, `statut ${r.status}`);

  console.log("\nInvitations en attente, renommage et effacement");
  const jetonAnnule = await tokenOf(dossierA, "mauvaise personne");
  const inv = await one("select id from invitations where label = 'mauvaise personne'");
  r = await celine.request(`/compte/dossier/${dossierA}/proches`);
  check("Céline voit l'invitation en attente", (await r.text()).includes("mauvaise personne"));
  r = await familleB.request(`/compte/dossier/${dossierA}/proches`);
  check("un proche ne voit pas les invitations en attente", r.ok && !(await r.text()).includes("mauvaise personne"));
  r = await familleB.request(`/api/dossiers/${dossierA}/invitations/${inv.id}`, { method: "DELETE" });
  check("un proche ne peut pas annuler une invitation", r.status === 403, `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierB}/invitations/${inv.id}`, { method: "DELETE" });
  check("une invitation ne s'annule pas depuis un autre dossier", r.status === 404, `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}/invitations/${inv.id}`, { method: "DELETE" });
  check("Céline annule l'invitation", r.ok, `statut ${r.status}`);
  r = await actor().request("/api/auth/register", { method: "POST", json: { name: "Trop Tard", email: "trop.tard@test.local", password: "MotDePasse1", invitation: jetonAnnule } });
  check("le lien annulé ne marche plus", r.status === 403, `statut ${r.status}`);

  r = await familleB.request(`/api/dossiers/${dossierA}`, { method: "PATCH", json: { name: "Piraté" } });
  check("un proche ne peut pas renommer un dossier", r.status === 403, `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}`, { method: "PATCH", json: { name: "X" } });
  check("un nom trop court est refusé", r.status === 422, `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}`, { method: "PATCH", json: { name: "Monsieur Robert D." } });
  check("Céline renomme le dossier", r.ok && (await one("select name from dossiers where id = $1", [dossierA])).name === "Monsieur Robert D.");
  r = await familleB.request(`/compte/dossier/${dossierA}/reglages`);
  check("un proche n'a pas accès aux réglages", r.status === 302, `statut ${r.status}`);

  r = await familleB.request(`/api/dossiers/${dossierA}`, { method: "DELETE", json: { confirm: "Monsieur Robert D." } });
  check("un proche ne peut pas effacer un dossier", r.status === 403, `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}`, { method: "DELETE", json: { confirm: "Monsieur" } });
  check("sans le nom exact, rien n'est effacé", r.status === 422 && Boolean(await one("select 1 from dossiers where id = $1", [dossierA])), `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}`, { method: "DELETE", json: { confirm: "Monsieur Robert D." }, origin: "https://site-malveillant.example" });
  check("effacement demandé par un autre site refusé", r.status === 403, `statut ${r.status}`);
  r = await celine.request(`/api/dossiers/${dossierA}`, { method: "DELETE", json: { confirm: "Monsieur Robert D." } });
  check("Céline efface le dossier", r.ok, `statut ${r.status}`);
  check("un proche d'un seul dossier est effacé avec lui", !(await one("select 1 from users where email like 'duo%'")));
  check("une personne qui a un autre dossier garde son compte", Boolean(await one("select 1 from users where email = 'anne@test.local'")));
  check("les administrateurs ne sont jamais effacés", Boolean(await one("select 1 from users where role = 'admin'")));
  const restes = await one(
    `select (select count(*) from files where dossier_id = $1) + (select count(*) from messages where dossier_id = $1)
          + (select count(*) from posts where dossier_id = $1) + (select count(*) from memberships where dossier_id = $1) as n`,
    [dossierA],
  );
  check("effacer un dossier efface tout ce qu'il contient", Number(restes.n) === 0, `${restes.n} restes`);

  console.log("\nCarte de visite digitale");
  r = await fetch(`${BASE}/carte`);
  const carte = await r.text();
  check("la carte s'ouvre sans compte et sans cookie", r.status === 200 && !r.headers.get("set-cookie"), `statut ${r.status}`);
  check("la carte reste hors de Google", carte.includes('content="noindex, nofollow"'));
  check("seulement les réseaux donnés par Céline, sans exemple", carte.includes('href="https://www.facebook.com/groups/1996480474320700"') && carte.includes('href="https://www.linkedin.com/in/c%C3%A9line-ben-neji-94654910b"') && !carte.includes("Instagram") && !carte.includes("tiktok.com"));
  r = await fetch(`${BASE}/carte.vcf`);
  const vcf = await r.text();
  check("la fiche contact est une vCard", r.status === 200 && (r.headers.get("content-type") ?? "").startsWith("text/vcard") && vcf.startsWith("BEGIN:VCARD\r\n") && vcf.endsWith("END:VCARD\r\n"));
  check("la fiche contact a le bon nom et le bon numéro", vcf.includes("FN:Céline Meunier Ben Neji") && vcf.includes("+33666309622"));
  check("les lignes de la fiche contact restent courtes", vcf.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));

  console.log("\nVisites du site et cookies");
  const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36";
  const browse = (path, headers = {}, method = "GET") =>
    fetch(BASE + path, { method, redirect: "manual", headers: { "user-agent": CHROME, "sec-fetch-dest": "document", "sec-fetch-site": "none", ...headers } });
  /** Ouvre la page, puis la signale comme le fait src/scripts/visite.ts après un geste (si le serveur l'a préparée). */
  const visit = async (path, headers = {}) => {
    const html = await (await browse(path, headers)).text();
    const page = /data-visite-page="([^"]*)"/.exec(html)?.[1];
    const source = /data-visite-source="([^"]*)"/.exec(html)?.[1];
    if (page) await signal({ page, source }, headers);
    return Boolean(page);
  };
  const signal = (body, headers = {}) =>
    fetch(BASE + "/api/visite", { method: "POST", headers: { "user-agent": CHROME, "content-type": "application/json", origin: BASE, ...headers, "sec-fetch-site": headers["sec-fetch-site"] === "evil" ? "cross-site" : "same-origin", "sec-fetch-dest": "empty" }, body: JSON.stringify(body) });
  const settle = () => new Promise((res) => setTimeout(res, 250));
  const totals = async () => {
    await settle();
    return one("select coalesce(sum(views), 0)::int as v, coalesce(sum(arrivals), 0)::int as a from visit_counts");
  };
  const start = await totals();
  r = await browse("/");
  check("une visite ne dépose aucun cookie", !r.headers.get("set-cookie"));
  let t = await totals();
  check("une page ouverte sans aucun geste (robot) ne compte pas", t.v === start.v && t.a === start.a, JSON.stringify(t));
  await visit("/");
  t = await totals();
  check("une arrivée est comptée", t.v === start.v + 1 && t.a === start.a + 1, JSON.stringify(t));
  await visit("/services", { "sec-fetch-site": "same-origin", referer: BASE + "/" });
  t = await totals();
  check("une page ouverte depuis le site n'est pas une nouvelle visite", t.v === start.v + 2 && t.a === start.a + 1, JSON.stringify(t));
  await visit("/", { "sec-fetch-site": "cross-site", referer: "https://www.google.com/" });
  await visit("/", { "sec-fetch-site": "cross-site", referer: "https://google.com.pirate.example/" });
  await visit("/?src=carte");
  t = await totals();
  const src = Object.fromEntries((await db.query("select source, sum(arrivals)::int as n from visit_counts group by source")).rows.map((x) => [x.source, x.n]));
  check("provenances : Google, QR de la carte, autre site", src.google === 1 && src["qr-carte"] === 1 && src.autre === 1, JSON.stringify(src));
  const bot = { "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" };
  await visit("/", bot);
  await browse("/", { "sec-purpose": "prefetch" });
  await visit("/", { "sec-gpc": "1" });
  await visit("/", { "sec-fetch-dest": "empty" });
  await visit("/nimporte-quoi");
  await visit("/compte/connexion");
  // Signaux envoyés directement, sans passer par la page.
  await signal({ page: "/", source: "direct" }, bot);
  await signal({ page: "/", source: "direct" }, { "sec-gpc": "1" });
  await signal({ page: "/adresse-inventee", source: "direct" });
  await signal({ page: "/", source: "source-inventee" });
  await signal({ page: ["/"], source: "direct" });
  r = await signal({ page: "/", source: "direct" }, { "sec-fetch-site": "evil" });
  check("signal envoyé par un autre site refusé", r.status === 403, `statut ${r.status}`);
  await celine.request("/api/visite", { method: "POST", json: { page: "/", source: "direct" }, headers: { "user-agent": CHROME } });
  const own = await (await celine.request("/", { headers: { "user-agent": CHROME, "sec-fetch-dest": "document", "sec-fetch-site": "none" } })).text();
  check("rien n'est mesuré pour une personne connectée", !own.includes("data-visite-page"));
  const after = await totals();
  check("robots, préchargements, refus de suivi, pages inconnues et personnes connectées ne comptent pas", after.v === t.v, `${after.v} au lieu de ${t.v}`);
  check("aucune adresse IP ni navigateur dans les tables", (await one("select count(*)::int as n from information_schema.columns where table_name in ('visit_counts', 'visit_visitors', 'cookie_consents') and column_name ~ 'ip|agent|user'")).n === 0);

  const choose = (choix, { cookie = "", origin = BASE } = {}) =>
    fetch(BASE + "/api/cookies", { method: "POST", headers: { "content-type": "application/json", origin, cookie, "user-agent": CHROME }, body: JSON.stringify({ choix }) });
  const jar = (res) => Object.fromEntries(res.headers.getSetCookie().map((c) => c.split(";")[0].split("=")));
  r = await choose("oui", { origin: "https://site-malveillant.example" });
  check("choix envoyé par un autre site refusé", r.status === 403, `statut ${r.status}`);
  r = await choose("peut-etre");
  check("choix inconnu refusé", r.status === 422, `statut ${r.status}`);
  r = await choose("non");
  check("refuser : seul le choix est retenu", r.ok && jar(r).sdcj_choix === "non-1" && !jar(r).sdcj_visite, JSON.stringify(jar(r)));
  check("refuser n'enregistre personne", (await one("select (select count(*) from visit_visitors) + (select count(*) from cookie_consents) as n")).n === "0");
  r = await choose("oui");
  const accepted = jar(r);
  const visitCookie = r.headers.getSetCookie().find((c) => c.startsWith("sdcj_visite="));
  check("accepter : cookie maison illisible par les scripts, 6 mois", accepted.sdcj_choix === "oui-1" && /HttpOnly/i.test(visitCookie ?? "") && /Max-Age=15552000/i.test(visitCookie ?? ""), visitCookie?.replace(/=[^;]*/, "=…"));
  check("la base garde une empreinte, jamais le cookie", Boolean(await one("select 1 from cookie_consents where visitor_hash <> $1 and version = '1'", [accepted.sdcj_visite])));
  const cookieHeader = `sdcj_choix=oui-1; sdcj_visite=${accepted.sdcj_visite}`;
  await visit("/", { cookie: cookieHeader });
  await visit("/contact", { cookie: cookieHeader });
  await visit("/", { cookie: "sdcj_choix=oui-1; sdcj_visite=invente" });
  await settle();
  check("la même personne compte une fois, un cookie inventé jamais", (await one("select count(*)::int as n from visit_visitors")).n === 1);
  r = await celine.request("/compte/visites");
  const page = await r.text();
  check("Céline voit les visites", r.status === 200 && page.includes("Personnes différentes") && page.includes("QR code de la carte"), `statut ${r.status}`);
  for (const jours of [7, 90, 365]) check(`période de ${jours} jours`, (await celine.request(`/compte/visites?jours=${jours}`)).status === 200);
  r = await familleB.request("/compte/visites");
  check("un proche ne voit pas les visites", r.status === 302, `statut ${r.status}`);
  r = await intrus.request("/compte/visites");
  check("un inconnu ne voit pas les visites", r.status === 302, `statut ${r.status}`);
  r = await choose("non", { cookie: cookieHeader });
  check("changer d'avis efface le cookie et la trace", /sdcj_visite=(deleted)?;.*(Max-Age=0|Expires=Thu, 01 Jan 1970)/i.test(r.headers.getSetCookie().find((c) => c.startsWith("sdcj_visite=")) ?? "") && (await one("select (select count(*) from visit_visitors) + (select count(*) from cookie_consents) as n")).n === "0", JSON.stringify(jar(r)));
  const home = await (await browse("/")).text();
  check("bandeau masqué sans script, refuser et accepter au même niveau", /data-cookies-banner[^>]*hidden/.test(home) && home.includes('data-cookies-choice="non"') && home.includes('data-cookies-choice="oui"') && home.includes("Gérer mes cookies"));

  await db.end();
} catch (e) {
  failures++;
  console.error("\nErreur pendant le test :", e);
} finally {
  server.kill();
  await postgres.stop();
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failures === 0 ? "\nTout est bon ✅\n" : `\n${failures} vérification(s) en échec ❌\n`);
process.exit(failures === 0 ? 0 : 1);
