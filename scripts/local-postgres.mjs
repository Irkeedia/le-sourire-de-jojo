/** Postgres local pour les essais et les tests (aucune installation sur la machine). */
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

export async function startLocalPostgres({ dataDir, port, persistent }) {
  const server = new EmbeddedPostgres({
    databaseDir: dataDir,
    port,
    user: "jojo",
    password: "local",
    persistent,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
  });
  if (!existsSync(`${dataDir}/PG_VERSION`)) await server.initialise();
  await server.start();
  const url = `postgresql://jojo:local@127.0.0.1:${port}/postgres`;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  await client.query(await readFile(new URL("../db/schema.sql", import.meta.url), "utf8"));
  await client.end();
  return { url, stop: () => server.stop() };
}
