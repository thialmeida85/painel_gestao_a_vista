import { Pool } from "pg";
import type { CommercialSnapshot } from "../client/src/lib/commercial";

let pool: Pool | null = null;

function getPool() {
  if (!process.env.DATABASE_URL) return null;
  if (!pool) {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 240_000,
      connectionTimeoutMillis: 10_000,
      keepAlive: true,
    });
    pool.on("error", (error) => console.warn("[Commercial DB] idle client error:", error.message));
  }
  return pool;
}

export async function checkCommercialDatabase() {
  const db = getPool();
  if (!db) return false;
  try {
    await db.query("select 1");
    return true;
  } catch (error) {
    console.warn("[Commercial DB] health check failed:", error instanceof Error ? error.message : error);
    return false;
  }
}

export async function getCurrentCommercialSnapshot(): Promise<CommercialSnapshot | null> {
  const db = getPool();
  if (!db) return null;
  const result = await db.query<{ payload: CommercialSnapshot }>(
    "select payload from commercial_snapshots where is_current = true order by captured_at desc limit 1",
  );
  return result.rows[0]?.payload ?? null;
}

export async function recordCommercialImport(input: {
  filename: string;
  rowCount: number;
  headers: string[];
  acceptedCount?: number;
  rejectedCount?: number;
}) {
  const db = getPool();
  if (!db) return null;
  const result = await db.query<{ id: string; imported_at: string }>(
    `insert into commercial_imports (filename, row_count, accepted_count, rejected_count, headers)
     values ($1, $2, $3, $4, $5::jsonb)
     returning id, imported_at`,
    [input.filename, input.rowCount, input.acceptedCount ?? input.rowCount, input.rejectedCount ?? 0, JSON.stringify(input.headers)],
  );
  return result.rows[0] ?? null;
}

export async function listCommercialImports(limit = 20) {
  const db = getPool();
  if (!db) return [];
  const result = await db.query(
    `select id, filename, row_count as "rowCount", accepted_count as "acceptedCount",
            rejected_count as "rejectedCount", headers, status, imported_at as "importedAt"
       from commercial_imports order by imported_at desc limit $1`,
    [Math.min(Math.max(limit, 1), 100)],
  );
  return result.rows;
}
