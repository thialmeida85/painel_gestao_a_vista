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

export type CommercialFactRow = {
  dedupKey: string;
  competencia: string;
  dataVenda: string | null;
  canal: string;
  tipoVendedor: string;
  vendedor: string;
  regiao: string | null;
  cidade: string | null;
  cliente: string | null;
  volumeKg: number | null;
  valorBrl: number | null;
  margin1Brl: number | null;
  margin2Brl: number | null;
  metaKg: number | null;
  metaBrl: number | null;
  fonteTipo: string;
  fonteArquivo: string;
  fonteAba: string | null;
  fonteLinha: number | null;
  payload?: Record<string, unknown>;
};

const FACTS_DDL = `
create table if not exists commercial_facts (
  dedup_key text primary key,
  competencia text not null,
  data_venda date,
  canal text not null,
  tipo_vendedor text not null default 'Interno',
  vendedor text not null,
  regiao text,
  cidade text,
  cliente text,
  volume_kg numeric,
  valor_brl numeric,
  margin1_brl numeric,
  margin2_brl numeric,
  meta_kg numeric,
  meta_brl numeric,
  fonte_tipo text not null,
  fonte_arquivo text not null,
  fonte_aba text,
  fonte_linha integer,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists commercial_facts_competencia_idx on commercial_facts (competencia);
create index if not exists commercial_facts_seller_idx on commercial_facts (canal, vendedor);
`;

/** Upsert idempotente: reenviar o mesmo arquivo atualiza a linha, nunca duplica. */
export async function upsertCommercialFacts(rows: CommercialFactRow[]) {
  const db = getPool();
  if (!db) throw new Error("DATABASE_URL não está configurado.");
  if (!rows.length) return { inserted: 0, updated: 0 };
  await db.query(FACTS_DDL);
  const client = await db.connect();
  let inserted = 0;
  let updated = 0;
  try {
    await client.query("begin");
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      const values: unknown[] = [];
      const tuples = chunk.map((r, j) => {
        const b = j * 20;
        values.push(
          r.dedupKey, r.competencia, r.dataVenda, r.canal, r.tipoVendedor, r.vendedor,
          r.regiao, r.cidade, r.cliente, r.volumeKg, r.valorBrl, r.margin1Brl, r.margin2Brl,
          r.metaKg, r.metaBrl, r.fonteTipo, r.fonteArquivo, r.fonteAba, r.fonteLinha,
          JSON.stringify(r.payload ?? {}),
        );
        return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8},$${b + 9},$${b + 10},$${b + 11},$${b + 12},$${b + 13},$${b + 14},$${b + 15},$${b + 16},$${b + 17},$${b + 18},$${b + 19},$${b + 20}::jsonb)`;
      });
      const res = await client.query(
        `insert into commercial_facts (dedup_key, competencia, data_venda, canal, tipo_vendedor, vendedor, regiao, cidade, cliente, volume_kg, valor_brl, margin1_brl, margin2_brl, meta_kg, meta_brl, fonte_tipo, fonte_arquivo, fonte_aba, fonte_linha, payload)
         values ${tuples.join(",")}
         on conflict (dedup_key) do update set
           competencia = excluded.competencia, data_venda = excluded.data_venda, canal = excluded.canal,
           tipo_vendedor = excluded.tipo_vendedor, vendedor = excluded.vendedor, regiao = excluded.regiao,
           cidade = excluded.cidade, cliente = excluded.cliente, volume_kg = excluded.volume_kg,
           valor_brl = excluded.valor_brl, margin1_brl = excluded.margin1_brl, margin2_brl = excluded.margin2_brl,
           meta_kg = excluded.meta_kg, meta_brl = excluded.meta_brl, fonte_tipo = excluded.fonte_tipo,
           fonte_arquivo = excluded.fonte_arquivo, fonte_aba = excluded.fonte_aba, fonte_linha = excluded.fonte_linha,
           payload = excluded.payload, updated_at = now()
         returning (xmax = 0) as inserted`,
        values,
      );
      inserted += res.rows.filter((x: { inserted: boolean }) => x.inserted).length;
      updated += res.rows.length - res.rows.filter((x: { inserted: boolean }) => x.inserted).length;
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
  return { inserted, updated };
}

export async function listCommercialFactsAsRows(): Promise<Record<string, string>[]> {
  const db = getPool();
  if (!db) return [];
  await db.query(FACTS_DDL);
  const result = await db.query(
    `select competencia, coalesce(data_venda::text, '') as data_venda, canal, tipo_vendedor, vendedor,
            coalesce(regiao, '') as regiao, coalesce(cidade, '') as cidade, coalesce(cliente, '') as cliente,
            coalesce(volume_kg::text, '') as volume_kg, coalesce(valor_brl::text, '') as valor_brl,
            coalesce(margin1_brl::text, '') as margin1_brl, coalesce(margin2_brl::text, '') as margin2_brl,
            coalesce(meta_kg::text, '') as meta_kg, coalesce(meta_brl::text, '') as meta_brl,
            fonte_tipo
     from commercial_facts where fonte_tipo in ('sale','base','margin','target') order by competencia, canal, vendedor`,
  );
  return result.rows as Record<string, string>[];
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
