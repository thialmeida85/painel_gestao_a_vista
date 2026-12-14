import "dotenv/config";
import pg from "pg";

const TABLES = [
  "commercial_regions",
  "commercial_sellers",
  "commercial_facts",
  "commercial_imports",
  "commercial_snapshots",
];

const confirm = process.argv.includes("--confirm-clear");
const dryRun = process.argv.includes("--dry-run");

if (!process.env.DATABASE_URL) {
  console.error("[clear] DATABASE_URL nao configurado.");
  process.exit(1);
}
if (!confirm && !dryRun) {
  console.error("[clear] Uso: node scripts/clear-commercial-data.mjs --dry-run | --confirm-clear");
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function countTable(table) {
  try {
    const res = await pool.query(`select count(*)::int as n from ${table}`);
    return Number(res.rows[0]?.n ?? 0);
  } catch {
    return null;
  }
}

try {
  console.log("[clear] Contagem antes:");
  for (const table of TABLES) {
    const n = await countTable(table);
    console.log(`  ${table}: ${n === null ? "(tabela ausente)" : n}`);
  }
  if (dryRun) {
    console.log("[clear] Dry-run: nada apagado. Rode com --confirm-clear para limpar.");
  } else {
    for (const table of TABLES) {
      try {
        await pool.query(`truncate table ${table} restart identity cascade`);
        console.log(`  truncate ${table}: ok`);
      } catch (error) {
        // TRUNCATE nao aceita IF EXISTS no Postgres; tabela ausente e' ignorada.
        if (error && typeof error === "object" && "code" in error && error.code === "42P01") {
          console.log(`  truncate ${table}: (tabela ausente, ignorada)`);
        } else {
          throw error;
        }
      }
    }
    console.log("[clear] Contagem depois:");
    for (const table of TABLES) {
      const n = await countTable(table);
      console.log(`  ${table}: ${n === null ? "(tabela ausente)" : n}`);
    }
    console.log("[clear] Limpeza concluida. users/app_settings preservados.");
  }
} catch (error) {
  console.error("[clear] Falha:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
