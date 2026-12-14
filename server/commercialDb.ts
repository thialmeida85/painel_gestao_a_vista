import { Pool } from "pg";
import type { CommercialSnapshot } from "../client/src/lib/commercial";
import { normalizeTvSettings, type TvSettings } from "../client/src/lib/tvSettings";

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

export async function saveCurrentCommercialSnapshot(snapshot: CommercialSnapshot) {
  const db = getPool();
  if (!db) throw new Error("DATABASE_URL não está configurado.");
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query("update commercial_snapshots set is_current = false where is_current = true");
    const result = await client.query<{ id: string }>(
      `insert into commercial_snapshots (payload, is_current, captured_at, period_label, source)
       values ($1::jsonb, true, now(), $2, 'spreadsheet')
       returning id`,
      [JSON.stringify(snapshot), snapshot.period],
    );
    const snapshotId = result.rows[0]?.id;
    if (!snapshotId) throw new Error("O snapshot comercial não retornou um identificador.");
    await client.query(
      `insert into commercial_sellers
       (snapshot_id, name, region, channel, seller_type, volume, value, average_price, target_percent)
       select $1, seller->>'name', seller->>'region', seller->>'channel', seller->>'sellerType',
              (seller->>'volume')::numeric, (seller->>'value')::numeric,
              (seller->>'averagePrice')::numeric,
              coalesce((seller->>'targetPercent')::numeric, 0)
         from jsonb_array_elements($2::jsonb) as seller`,
      [snapshotId, JSON.stringify(snapshot.sellers)],
    );
    await client.query(
      `insert into commercial_regions
       (snapshot_id, region, sales, potential, share, cities)
       select $1, region->>'region', (region->>'sales')::numeric,
              (region->>'potential')::numeric, (region->>'share')::numeric,
              (region->>'cities')::integer
         from jsonb_array_elements($2::jsonb) as region`,
      [snapshotId, JSON.stringify(snapshot.regions)],
    );
    await client.query("commit");
    return snapshotId;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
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

const TV_SETTINGS_KEY = "tv_schedule";

export function normalizeTvSettingsForCounts(input: unknown, counts: { internal?: number; retail?: number; representatives?: number; regions?: number } = {}): TvSettings {
  return normalizeTvSettings(input, counts);
}

export async function getTvSettings(counts: { internal?: number; retail?: number; representatives?: number; regions?: number } = {}): Promise<TvSettings | null> {
  const db = getPool();
  if (!db) return null;
  try {
    await db.query(`create table if not exists app_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now())`);
    const result = await db.query<{ value: TvSettings }>("select value from app_settings where key = $1", [TV_SETTINGS_KEY]);
    if (!result.rows[0]?.value) return null;
    return normalizeTvSettingsForCounts(result.rows[0].value, counts);
  } catch (error) {
    console.warn("[TV Settings] Failed to read settings:", error instanceof Error ? error.message : error);
    return null;
  }
}

export async function saveTvSettings(input: unknown, counts: { internal?: number; retail?: number; representatives?: number; regions?: number } = {}): Promise<TvSettings> {
  const settings = normalizeTvSettingsForCounts(input, counts);
  const db = getPool();
  if (!db) throw new Error("DATABASE_URL não está configurado.");
  await db.query(`create table if not exists app_settings (key text primary key, value jsonb not null, updated_at timestamptz not null default now())`);
  await db.query(
    `insert into app_settings (key, value, updated_at) values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [TV_SETTINGS_KEY, JSON.stringify(settings)],
  );
  return settings;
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
