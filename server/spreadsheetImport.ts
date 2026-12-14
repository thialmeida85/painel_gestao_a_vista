import * as XLSX from "xlsx";
import type { CommercialFactRow } from "./commercialDb";

export type ImportResult = {
  filename: string;
  facts: CommercialFactRow[];
  accepted: number;
  rejected: number;
  rejectedByReason: Record<string, number>;
  sheets: string[];
  profiles: string[];
};

function canon(v: unknown): string {
  return String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function keyPart(v: unknown): string {
  return canon(v).replace(/ /g, "_");
}
function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v).replace(/R\$|%|\s/g, "");
  const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}
function str(v: unknown): string {
  return String(v ?? "").trim();
}
function dateIso(v: unknown): string | null {
  if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = String(v ?? "").trim();
  if (!s) return null;
  const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2].padStart(2, "0")}-${br[1].padStart(2, "0")}`;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}
function monthOf(iso: string | null, fallback: unknown): string | null {
  if (iso) return iso.slice(0, 7);
  const s = str(fallback);
  const br = s.match(/^(\d{4})[-/](\d{1,2})/);
  if (br) return `${br[1]}-${br[2].padStart(2, "0")}`;
  return null;
}
function channelOf(v: unknown, seller: string): string | null {
  const s = canon(v);
  if (s.includes("varejo") || s === "vare") return "Varejo";
  if (s.includes("atacado")) return "Atacado";
  if (/^(vare|varc|vcorp)\b/iu.test(seller)) return "Varejo";
  if (/^(atf|atr)\b/iu.test(seller)) return "Atacado";
  return null;
}
function sellerTypeOf(seller: string, explicit?: unknown): string {
  const s = canon(explicit);
  if (s.includes("representante")) return "Representante";
  if (/^atr\b/iu.test(seller) || /\batr\b/iu.test(seller)) return "Representante";
  return "Interno";
}
function cleanSeller(name: string): string {
  return name.replace(/^(VARE|VARC|VCORP|ATF|ATR|CMP|SUP)\s*-\s*/i, "").trim();
}
function findHeaderCol(headers: string[], aliases: string[]): number {
  const wanted = aliases.map(canon);
  return headers.findIndex((h) => wanted.includes(canon(h)));
}
function cellText(cell: unknown): string {
  return cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? "");
}

function matrixFromSheet(ws: XLSX.WorkSheet): unknown[][] {
  const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
  const rows: unknown[][] = [];
  for (let r = range.s.r; r <= range.e.r; r += 1) {
    const row: unknown[] = [];
    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      row.push(cell ? cell.v : undefined);
    }
    rows.push(row);
  }
  return rows;
}

function parseBase(filename: string, sheetName: string, matrix: unknown[][], out: CommercialFactRow[], reject: (reason: string) => void) {
  if (!matrix.length) return;
  const headers = matrix[0].map((h) => str(h));
  const col = {
    competencia: findHeaderCol(headers, ["competencia"]),
    data: findHeaderCol(headers, ["data venda", "data", "data documento pedido"]),
    canal: findHeaderCol(headers, ["canal"]),
    tipo: findHeaderCol(headers, ["tipo vendedor", "tipo"]),
    vendedor: findHeaderCol(headers, ["vendedor", "representante"]),
    regiao: findHeaderCol(headers, ["regiao"]),
    cidade: findHeaderCol(headers, ["cidade"]),
    cliente: findHeaderCol(headers, ["cliente"]),
    volume: findHeaderCol(headers, ["volume kg", "peso", "peso total"]),
    valor: findHeaderCol(headers, ["valor brl", "valor total", "valor"]),
    m1: findHeaderCol(headers, ["margin1 brl", "margem 1"]),
    m2: findHeaderCol(headers, ["margin2 brl", "margem 2", "mcii"]),
    metakg: findHeaderCol(headers, ["meta kg"]),
    metabr: findHeaderCol(headers, ["meta brl", "meta valor"]),
  };
  for (let i = 1; i < matrix.length; i += 1) {
    const row = matrix[i];
    if (!row.some((c) => str(c))) continue;
    const sellerRaw = col.vendedor >= 0 ? str(row[col.vendedor]) : "";
    const iso = col.data >= 0 ? dateIso(row[col.data]) : null;
    const comp = monthOf(iso, col.competencia >= 0 ? row[col.competencia] : "");
    const canal = channelOf(col.canal >= 0 ? row[col.canal] : "", sellerRaw);
    const volume = col.volume >= 0 ? num(row[col.volume]) : null;
    const valor = col.valor >= 0 ? num(row[col.valor]) : null;
    if (!comp) { reject("competencia_invalida"); continue; }
    if (!canal) { reject("canal_nao_reconhecido"); continue; }
    if (!sellerRaw) { reject("vendedor_ausente"); continue; }
    if (volume === null && valor === null) { reject("volume_e_valor_ausentes"); continue; }
    out.push({
      dedupKey: `base|${comp}|${canal}|${keyPart(sellerRaw)}|${keyPart(col.regiao >= 0 ? row[col.regiao] : "")}|${keyPart(col.cidade >= 0 ? row[col.cidade] : "")}|${keyPart(col.cliente >= 0 ? row[col.cliente] : "")}|${iso ?? ""}|${volume ?? ""}|${valor ?? ""}`,
      competencia: comp, dataVenda: iso, canal,
      tipoVendedor: sellerTypeOf(sellerRaw, col.tipo >= 0 ? row[col.tipo] : ""),
      vendedor: cleanSeller(sellerRaw),
      regiao: col.regiao >= 0 ? str(row[col.regiao]) || null : null,
      cidade: col.cidade >= 0 ? str(row[col.cidade]) || null : null,
      cliente: col.cliente >= 0 ? str(row[col.cliente]) || null : null,
      volumeKg: volume, valorBrl: valor,
      margin1Brl: col.m1 >= 0 ? num(row[col.m1]) : null,
      margin2Brl: col.m2 >= 0 ? num(row[col.m2]) : null,
      metaKg: col.metakg >= 0 ? num(row[col.metakg]) : null,
      metaBrl: col.metabr >= 0 ? num(row[col.metabr]) : null,
      fonteTipo: "base", fonteArquivo: filename, fonteAba: sheetName, fonteLinha: i + 1,
    });
  }
}

function headerRowIndex(matrix: unknown[][], required: string[]): number {
  for (let i = 0; i < Math.min(matrix.length, 10); i += 1) {
    const cells = matrix[i].map((c) => canon(c));
    if (required.every((r) => cells.some((c) => c.includes(canon(r))))) return i;
  }
  return -1;
}

function parseProduction(filename: string, sheetName: string, matrix: unknown[][], out: CommercialFactRow[], reject: (reason: string) => void) {
  const hi = headerRowIndex(matrix, ["pedido"]);
  if (hi < 0) return;
  const headers = matrix[hi].map((h) => str(h));
  const iPedido = findHeaderCol(headers, ["pedido"]);
  const iCanal = findHeaderCol(headers, ["canal"]);
  const iVend = findHeaderCol(headers, ["vendedor"]);
  const iReg = findHeaderCol(headers, ["regiao", "região"]);
  const iPesoNF = findHeaderCol(headers, ["peso nf"]);
  const iTotNF = findHeaderCol(headers, ["total nf", "total"]);
  const iDataNF = findHeaderCol(headers, ["data nota fiscal", "data nf"]);
  const iDataDoc = findHeaderCol(headers, ["data documento pedido"]);
  // A Produção é por item do pedido: agrega por pedido para não somar o total do pedido N vezes.
  const byOrder = new Map<string, CommercialFactRow & { _v: number; _val: number }>();
  for (let i = hi + 1; i < matrix.length; i += 1) {
    const row = matrix[i];
    const sellerRaw = iVend >= 0 ? str(row[iVend]) : "";
    const pedido = iPedido >= 0 ? str(row[iPedido]) : "";
    const iso = dateIso(iDataNF >= 0 ? row[iDataNF] : iDataDoc >= 0 ? row[iDataDoc] : "");
    const comp = iso ? iso.slice(0, 7) : null;
    const canal = channelOf(iCanal >= 0 ? row[iCanal] : "", sellerRaw);
    const volume = iPesoNF >= 0 ? num(row[iPesoNF]) : null;
    const valor = iTotNF >= 0 ? num(row[iTotNF]) : null;
    if (!comp) { reject("data_nf_ausente"); continue; }
    if (!canal) { reject("canal_nao_reconhecido"); continue; }
    if (!sellerRaw) { reject("vendedor_ausente"); continue; }
    if (!pedido) { reject("pedido_ausente"); continue; }
    if (volume === null && valor === null) { reject("volume_e_valor_ausentes"); continue; }
    const dedupKey = `prod|${pedido}|${comp}|${canal}|${keyPart(sellerRaw)}|${iso ?? ""}`;
    const prev = byOrder.get(dedupKey);
    if (prev) {
      prev._v += volume ?? 0;
      prev._val += valor ?? 0;
      prev.volumeKg = prev._v;
      prev.valorBrl = prev._val;
    } else {
      byOrder.set(dedupKey, {
        dedupKey,
        competencia: comp, dataVenda: iso, canal,
        tipoVendedor: sellerTypeOf(sellerRaw),
        vendedor: cleanSeller(sellerRaw),
        regiao: iReg >= 0 ? str(row[iReg]) || null : null,
        cidade: null, cliente: null,
        volumeKg: volume, valorBrl: valor,
        margin1Brl: null, margin2Brl: null, metaKg: null, metaBrl: null,
        fonteTipo: "sale", fonteArquivo: filename, fonteAba: sheetName, fonteLinha: i + 1,
        payload: { pedido },
        _v: volume ?? 0, _val: valor ?? 0,
      });
    }
  }
  for (const fact of byOrder.values()) {
    const { _v, _val, ...rest } = fact;
    out.push(rest);
  }
}

function parseMarginSeller(filename: string, sheetName: string, matrix: unknown[][], out: CommercialFactRow[], reject: (reason: string) => void) {
  const hi = headerRowIndex(matrix, ["vendedor"]);
  if (hi < 0) return;
  const headers = matrix[hi].map((h) => str(h));
  const iMerc = findHeaderCol(headers, ["mercado"]);
  const iVend = findHeaderCol(headers, ["vendedor"]);
  const iVolA = findHeaderCol(headers, ["volume real", "volume"]);
  const iRL = findHeaderCol(headers, ["receita liquida real", "receita liquida", "rl real"]);
  const iMciiRs = findHeaderCol(headers, ["mcii rs", "mcii r$", "mcii"]);
  const iFam = findHeaderCol(headers, ["familia"]);
  // Competência: data-base no nome do arquivo (ex.: 20261127) ou cabeçalho com data.
  const fileMonth = filename.match(/(\d{4})(\d{2})(\d{2})/);
  const compFallback = fileMonth ? `${fileMonth[1]}-${fileMonth[2]}` : null;
  for (let i = hi + 1; i < matrix.length; i += 1) {
    const row = matrix[i];
    const fam = iFam >= 0 ? str(row[iFam]).toLowerCase() : "";
    if (fam && fam !== "total") continue;
    const sellerRaw = iVend >= 0 ? str(row[iVend]) : "";
    const canal = channelOf(iMerc >= 0 ? row[iMerc] : "", sellerRaw);
    const volume = iVolA >= 0 ? num(row[iVolA]) : null;
    const rl = iRL >= 0 ? num(row[iRL]) : null;
    const mcii = iMciiRs >= 0 ? num(row[iMciiRs]) : null;
    if (!sellerRaw) { reject("vendedor_ausente"); continue; }
    if (!canal) { reject("canal_nao_reconhecido"); continue; }
    if (!compFallback) { reject("competencia_invalida"); continue; }
    out.push({
      dedupKey: `margin|${compFallback}|${canal}|${keyPart(sellerRaw)}`,
      competencia: compFallback, dataVenda: null, canal,
      tipoVendedor: sellerTypeOf(sellerRaw),
      vendedor: cleanSeller(sellerRaw),
      regiao: null, cidade: null, cliente: null,
      volumeKg: volume, valorBrl: rl,
      margin1Brl: null, margin2Brl: mcii, metaKg: null, metaBrl: null,
      fonteTipo: "margin", fonteArquivo: filename, fonteAba: sheetName, fonteLinha: i + 1,
    });
  }
}

function parseTargets(filename: string, sheetName: string, matrix: unknown[][], out: CommercialFactRow[], reject: (reason: string) => void) {
  const hi = headerRowIndex(matrix, ["vendedor"]);
  if (hi < 0) return;
  const headers = matrix[hi].map((h) => str(h));
  const iMerc = findHeaderCol(headers, ["mercado", "canal"]);
  const iVend = findHeaderCol(headers, ["vendedor"]);
  const iVol = findHeaderCol(headers, ["volume meta", "meta volume", "volume"]);
  const iMes = findHeaderCol(headers, ["mes", "competencia", "data base"]);
  for (let i = hi + 1; i < matrix.length; i += 1) {
    const row = matrix[i];
    const sellerRaw = iVend >= 0 ? str(row[iVend]) : "";
    if (!sellerRaw || sellerRaw.toLowerCase() === "total") continue;
    const canal = channelOf(iMerc >= 0 ? row[iMerc] : "", sellerRaw);
    const metaKg = iVol >= 0 ? num(row[iVol]) : null;
    const mesTxt = iMes >= 0 ? str(row[iMes]) : "";
    const mm = mesTxt.match(/(\d{4})[-/](\d{1,2})/);
    const comp = mm ? `${mm[1]}-${mm[2].padStart(2, "0")}` : null;
    if (!canal) { reject("canal_nao_reconhecido"); continue; }
    if (!comp) { reject("competencia_invalida"); continue; }
    if (metaKg === null) { reject("meta_ausente"); continue; }
    out.push({
      dedupKey: `target|${comp}|${canal}|${keyPart(sellerRaw)}`,
      competencia: comp, dataVenda: null, canal,
      tipoVendedor: sellerTypeOf(sellerRaw),
      vendedor: cleanSeller(sellerRaw),
      regiao: null, cidade: null, cliente: null,
      volumeKg: null, valorBrl: null, margin1Brl: null, margin2Brl: null,
      metaKg, metaBrl: null,
      fonteTipo: "target", fonteArquivo: filename, fonteAba: sheetName, fonteLinha: i + 1,
    });
  }
}

export function parseSpreadsheetBuffer(filename: string, buffer: Buffer): ImportResult {
  const facts: CommercialFactRow[] = [];
  const rejectedByReason: Record<string, number> = {};
  let rejected = 0;
  const reject = (reason: string) => { rejected += 1; rejectedByReason[reason] = (rejectedByReason[reason] ?? 0) + 1; };
  const profiles = new Set<string>();

  const isCsv = /\.csv$/i.test(filename);
  const matrices = new Map<string, unknown[][]>();
  if (isCsv) {
    const text = buffer.toString("utf-8");
    const delim = text.indexOf(";") >= 0 ? ";" : ",";
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    matrices.set("CSV", lines.map((l) => l.split(delim).map((c) => c.trim())));
  } else {
    const wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
    for (const name of wb.SheetNames) {
      const ws = wb.Sheets[name];
      if (ws) matrices.set(name, matrixFromSheet(ws));
    }
  }

  const lower = filename.toLowerCase();
  for (const [sheetName, matrix] of matrices) {
    const before = facts.length;
    if (sheetName === "BASE_COMERCIAL" || lower.endsWith(".csv")) {
      parseBase(filename, sheetName, matrix, facts, reject);
      if (facts.length > before) profiles.add("base_comercial");
    }
    if (/produ/i.test(filename) || /prodv6/i.test(sheetName)) {
      parseProduction(filename, sheetName, matrix, facts, reject);
      if (facts.length > before) profiles.add("gestao_producao");
    }
    if (/margem/i.test(filename) || /por vendedor/i.test(sheetName)) {
      parseMarginSeller(filename, sheetName, matrix, facts, reject);
      if (facts.length > before) profiles.add("margem_resumo");
    }
    if (/meta/i.test(filename) || /distribui/i.test(filename)) {
      parseTargets(filename, sheetName, matrix, facts, reject);
      if (facts.length > before) profiles.add("metas");
    }
  }

  // Dedup dentro do próprio arquivo (mesma chave natural): mantém a última ocorrência.
  const byKey = new Map<string, CommercialFactRow>();
  for (const f of facts) byKey.set(f.dedupKey, f);
  const deduped = [...byKey.values()];

  return {
    filename,
    facts: deduped,
    accepted: deduped.length,
    rejected,
    rejectedByReason,
    sheets: [...matrices.keys()],
    profiles: [...profiles],
  };
}
