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
  if (fallback instanceof Date && !isNaN(fallback.getTime())) return fallback.toISOString().slice(0, 7);
  const s = str(fallback);
  const ymd = s.match(/^(\d{4})[-/.](0?[1-9]|1[0-2])(?:[-/.]\d{1,2})?$/);
  if (ymd) return `${ymd[1]}-${ymd[2].padStart(2, "0")}`;
  const mdy = s.match(/^(0?[1-9]|1[0-2])[-/.](\d{4})$/);
  if (mdy) return `${mdy[2]}-${mdy[1].padStart(2, "0")}`;
  const compact = s.match(/^(\d{4})(0[1-9]|1[0-2])$/);
  if (compact) return `${compact[1]}-${compact[2]}`;
  return null;
}
function competenceFromFilename(filename: string): string | null {
  const separated = filename.match(/(20\d{2})[-_](0?[1-9]|1[0-2])(?:[-_](?:0[1-9]|[12]\d|3[01]))?(?!\d)/);
  if (separated) return `${separated[1]}-${separated[2].padStart(2, "0")}`;
  const compact = filename.match(/(20\d{2})(0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])(?!\d)/);
  if (compact) return `${compact[1]}-${compact[2]}`;
  const reversed = filename.match(/\b(0?[1-9]|1[0-2])[-_](20\d{2})\b/);
  if (reversed) return `${reversed[2]}-${reversed[1].padStart(2, "0")}`;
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
  const canonHeaders = headers.map((h) => canon(h));
  const exact = canonHeaders.findIndex((h) => wanted.includes(h));
  if (exact >= 0) return exact;
  // Flexivel: aceita "Volume (kg)", "Peso total liquido" etc. (planilhas genericas).
  for (const w of wanted) {
    const idx = canonHeaders.findIndex((ch) => ch.length > 0 && (ch.includes(w) || w.includes(ch)));
    if (idx >= 0) return idx;
  }
  return -1;
}
// Aliases genericos (espelhar em client/src/lib/spreadsheetPreview.ts).
const SELLER_ALIASES = ["vendedor", "representante", "consultor", "colaborador", "nome do vendedor"];
const VOLUME_ALIASES = ["volume kg", "peso total", "peso", "volume", "kg", "quantidade kg", "peso liquido", "peso bruto"];
const VALOR_ALIASES = ["valor brl", "valor total", "valor", "receita liquida", "receita", "faturamento", "valor venda", "total venda"];
const CANAL_ALIASES = ["canal", "mercado", "canal de venda"];
const COMP_ALIASES = ["competencia", "mes", "mes referencia", "periodo", "data base", "referencia"];
function baseHeaderRow(matrix: unknown[][]): number {
  const limit = Math.min(matrix.length, 10);
  for (let i = 0; i < limit; i += 1) {
    const headers = matrix[i].map((h) => str(h));
    const hasSeller = findHeaderCol(headers, SELLER_ALIASES) >= 0;
    const hasVolume = findHeaderCol(headers, VOLUME_ALIASES) >= 0;
    const hasValor = findHeaderCol(headers, VALOR_ALIASES) >= 0;
    if (hasSeller && hasVolume && hasValor) return i;
  }
  return -1;
}
function cellText(cell: unknown): string {
  return cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell ?? "");
}

function matrixFromSheet(ws: XLSX.WorkSheet): unknown[][] {
  try {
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
  } catch {
    return [];
  }
}

function parseBase(filename: string, sheetName: string, matrix: unknown[][], out: CommercialFactRow[], reject: (reason: string) => void) {
  if (!matrix.length) return;
  const hi = baseHeaderRow(matrix);
  if (hi < 0) { reject("cabecalho_nao_reconhecido"); return; }
  const headers = matrix[hi].map((h) => str(h));
  const col = {
    competencia: findHeaderCol(headers, COMP_ALIASES),
    data: findHeaderCol(headers, ["data venda", "data", "data documento pedido"]),
    canal: findHeaderCol(headers, CANAL_ALIASES),
    tipo: findHeaderCol(headers, ["tipo vendedor", "tipo"]),
    vendedor: findHeaderCol(headers, SELLER_ALIASES),
    regiao: findHeaderCol(headers, ["regiao"]),
    cidade: findHeaderCol(headers, ["cidade"]),
    cliente: findHeaderCol(headers, ["cliente"]),
    volume: findHeaderCol(headers, VOLUME_ALIASES),
    valor: findHeaderCol(headers, VALOR_ALIASES),
    m1: findHeaderCol(headers, ["margin1 brl", "margem 1"]),
    m2: findHeaderCol(headers, ["margin2 brl", "margem 2", "mcii"]),
    metakg: findHeaderCol(headers, ["meta kg"]),
    metabr: findHeaderCol(headers, ["meta brl", "meta valor"]),
  };
  const fileComp = competenceFromFilename(filename);
  for (let i = hi + 1; i < matrix.length; i += 1) {
    const row = matrix[i];
    if (!row.some((c) => str(c))) continue;
    const sellerRaw = col.vendedor >= 0 ? str(row[col.vendedor]) : "";
    const iso = col.data >= 0 ? dateIso(row[col.data]) : null;
    const comp = monthOf(iso, col.competencia >= 0 ? row[col.competencia] : "") ?? fileComp;
    const canalExplicit = col.canal >= 0 ? channelOf(row[col.canal], sellerRaw) : null;
    // Sem coluna canal (planilha generica): infere pelo prefixo do vendedor ou
    // assume Atacado/Interno. Com coluna mas valor invalido: rejeita a linha.
    const canal = canalExplicit ?? (col.canal < 0 ? "Atacado" : null);
    const volume = col.volume >= 0 ? num(row[col.volume]) : null;
    const valor = col.valor >= 0 ? num(row[col.valor]) : null;
    if (!comp) { reject("competencia_invalida"); continue; }
    if (!canal || (col.canal >= 0 && !canalExplicit)) { reject("canal_nao_reconhecido"); continue; }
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

function parseCsvText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/)[0] ?? "";
  const candidates = [";", ",", "\t", "|"];
  let delim = ",";
  let best = -1;
  for (const d of candidates) {
    const count = firstLine.split(d).length - 1;
    if (count > best) { best = count; delim = d; }
  }
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { field += '"'; i += 1; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delim) { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i += 1;
      row.push(field); field = "";
      if (row.some((v) => v.trim())) rows.push(row.map((v) => v.trim()));
      row = [];
    } else field += ch;
  }
  if (field || row.length) {
    row.push(field);
    if (row.some((v) => v.trim())) rows.push(row.map((v) => v.trim()));
  }
  return rows;
}

export function parseSpreadsheetBuffer(filename: string, buffer: Buffer): ImportResult {
  const facts: CommercialFactRow[] = [];
  const rejectedByReason: Record<string, number> = {};
  let rejected = 0;
  const reject = (reason: string) => { rejected += 1; rejectedByReason[reason] = (rejectedByReason[reason] ?? 0) + 1; };
  const profiles = new Set<string>();

  const isCsv = /\.csv$/i.test(filename);
  const matrices = new Map<string, unknown[][]>();
  let loadError: string | null = null;
  if (isCsv) {
    try {
      matrices.set("CSV", parseCsvText(buffer.toString("utf-8")));
    } catch {
      loadError = "arquivo_csv_invalido";
    }
  } else {
    try {
      const wb = XLSX.read(buffer, { type: "buffer", cellDates: true });
      for (const name of wb.SheetNames) {
        const ws = wb.Sheets[name];
        if (ws) matrices.set(name, matrixFromSheet(ws));
      }
      if (!matrices.size) loadError = "planilha_sem_abas";
    } catch {
      loadError = "formato_nao_suportado";
    }
  }
  if (loadError) {
    rejected += 1;
    rejectedByReason[loadError] = 1;
    return { filename, facts: [], accepted: 0, rejected, rejectedByReason, sheets: [...matrices.keys()], profiles: [] };
  }

  const lower = filename.toLowerCase();
  for (const [sheetName, matrix] of matrices) {
    if (!matrix.length) continue;
    const before = facts.length;
    const rejectedBefore = rejected;
    const namedBase = sheetName.toUpperCase() === "BASE_COMERCIAL" || lower.endsWith(".csv");
    const isProduction = /produ/i.test(filename) || /prodv6/i.test(sheetName);
    const isMargin = /margem/i.test(filename) || /por vendedor/i.test(sheetName);
    const isTargets = /meta/i.test(filename) || /distribui/i.test(filename);
    if (namedBase || (!isProduction && !isMargin && !isTargets && baseHeaderRow(matrix) >= 0)) {
      parseBase(filename, sheetName, matrix, facts, reject);
      if (facts.length > before) profiles.add("base_comercial");
    }
    if (isProduction && headerRowIndex(matrix, ["pedido"]) >= 0) {
      parseProduction(filename, sheetName, matrix, facts, reject);
      if (facts.length > before) profiles.add("gestao_producao");
    }
    if (isMargin && headerRowIndex(matrix, ["vendedor"]) >= 0) {
      parseMarginSeller(filename, sheetName, matrix, facts, reject);
      if (facts.length > before) profiles.add("margem_resumo");
    }
    if (isTargets && headerRowIndex(matrix, ["vendedor"]) >= 0) {
      parseTargets(filename, sheetName, matrix, facts, reject);
      if (facts.length > before) profiles.add("metas");
    }
    if (facts.length === before && rejected === rejectedBefore && !isProduction && !isMargin && !isTargets) {
      reject("perfil_nao_reconhecido");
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
