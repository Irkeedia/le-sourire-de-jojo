/**
 * Crée (ou complète) les tables de l'espace familles. Peut être relancé sans risque.
 *   DATABASE_URL="postgresql://…" npm run db:setup
 */
import { readFile } from "node:fs/promises";
import pg from "pg";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquante.");
  process.exit(1);
}
const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("begin");
  await client.query(await readFile(new URL("../db/schema.sql", import.meta.url), "utf8"));
  await client.query("commit");
  const { rows } = await client.query("select count(*)::int as n from information_schema.tables where table_schema = 'public'");
  console.log(`Tables en place : ${rows[0].n}.`);
} catch (e) {
  await client.query("rollback").catch(() => {});
  throw e;
} finally {
  await client.end();
}
