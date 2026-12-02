/**
 * Accès à Postgres (Neon en production). SQL simple et paramétré : aucun service propre à Neon,
 * la base peut donc être déplacée chez n'importe quel hébergeur Postgres (pg_dump / pg_restore).
 */
import pg from "pg";
import { getDatabaseUrl } from "@/lib/db-config";

let pool: pg.Pool | null = null;

function getPool(): pg.Pool {
  if (!pool) {
    const connectionString = getDatabaseUrl();
    if (!connectionString) throw new Error("Base de données non configurée.");
    pool = new pg.Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    // Neon met la base en veille : une connexion inactive coupée ne doit pas faire tomber le serveur.
    pool.on("error", (e) => console.error("Postgres (connexion inactive):", e.message));
  }
  return pool;
}

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  return (await getPool().query<T>(text, params)).rows;
}

export async function queryOne<T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  return (await query<T>(text, params))[0] ?? null;
}

/** Plusieurs écritures en bloc : tout passe, ou rien. */
export async function transaction<T>(run: (q: (text: string, params?: unknown[]) => Promise<pg.QueryResultRow[]>) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const result = await run(async (text, params = []) => (await client.query(text, params)).rows);
    await client.query("commit");
    return result;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
