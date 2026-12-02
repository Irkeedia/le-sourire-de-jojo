/**
 * Lance le site en local AVEC l'espace familles :
 * un Postgres local (données gardées dans .local-db/pg) + `astro dev`.
 *
 *   npm run dev:familles
 *
 * Compte de Céline pour les essais : créez-le sur /compte/inscription avec l'e-mail
 * celine@test.local (ou la valeur de ADMIN_EMAIL si vous la définissez avant la commande).
 * Deux copies du projet en parallèle : donner un autre port de base avec DEV_DB_PORT=5447.
 */
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { startLocalPostgres } from "./local-postgres.mjs";

mkdirSync(new URL("../.local-db/", import.meta.url).pathname, { recursive: true });
const db = await startLocalPostgres({
  dataDir: new URL("../.local-db/pg", import.meta.url).pathname,
  port: Number(process.env.DEV_DB_PORT || 5437),
  persistent: true,
});
const adminEmail = process.env.ADMIN_EMAIL || "celine@test.local";
console.log(`\nBase locale prête : ${db.url}\nCompte de Céline (à créer sur /compte/inscription) : ${adminEmail}\n`);

const astro = spawn("npx", ["astro", "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: db.url, ADMIN_EMAIL: adminEmail },
});

async function stop() {
  astro.kill("SIGINT");
  await db.stop();
  process.exit(0);
}
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
astro.on("exit", async (code) => {
  await db.stop();
  process.exit(code ?? 0);
});
