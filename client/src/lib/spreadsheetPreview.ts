// Pre-leitura no navegador (CSV/XLSX/XLS/ODS): espelha os aliases do servidor
// (server/spreadsheetImport.ts) para validar cabecalhos antes do upload.
export type SpreadsheetPreview = {
  headers: string[];
  rowCount: number;
  sheetName: string;
  sheetCount: number;
  hasCommercialHeaders: boolean;
};

const SELLER_ALIASES = ["vendedor", "representante", "consultor", "colaborador", "nome do vendedor"];
const VOLUME_ALIASES = ["volume kg", "peso total", "peso", "volume", "kg", "quantidade kg", "peso liquido", "peso bruto"];
const VALOR_ALIASES = ["valor brl", "valor total", "valor", "receita liquida", "receita", "faturamento", "valor venda", "total venda"];

function canon(v: unknown): string {
  return String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function findHeader(headers: string[], aliases: string[]): boolean {
  const ch = headers.map((h) => canon(h));
  const wanted = aliases.map(canon);
  if (ch.some((c) => wanted.includes(c))) return true;
  return wanted.some((w) => ch.some((c) => c.length > 0 && (c.includes(w) || w.includes(c))));
}
function parseCsvText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/)[0] ?? "";
  let delim = ",";
  let best = -1;
  for (const d of [";", ",", "\t", "|"]) {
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
function previewFromMatrix(matrix: unknown[][], sheetName: string, sheetCount: number): SpreadsheetPreview {
  const limit = Math.min(matrix.length, 10);
  for (let i = 0; i < limit; i += 1) {
    const headers = matrix[i].map((c) => String(c ?? "").trim());
    const hasCommercialHeaders = findHeader(headers, SELLER_ALIASES) && findHeader(headers, VOLUME_ALIASES) && findHeader(headers, VALOR_ALIASES);
    if (hasCommercialHeaders) {
      const rowCount = matrix.slice(i + 1).filter((r) => r.some((c) => String(c ?? "").trim())).length;
      return { headers, rowCount, sheetName, sheetCount, hasCommercialHeaders };
    }
  }
  const first = matrix[0] ?? [];
  return { headers: first.map((c) => String(c ?? "").trim()), rowCount: Math.max(0, matrix.length - 1), sheetName, sheetCount, hasCommercialHeaders: false };
}

export async function previewSpreadsheetFile(file: File): Promise<SpreadsheetPreview> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv") || name.endsWith(".txt")) {
    const matrix = parseCsvText(await file.text());
    return previewFromMatrix(matrix, "CSV", 1);
  }
  const XLSX = await import("xlsx");
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: "array", cellDates: true });
  const names = wb.SheetNames.filter((n) => wb.Sheets[n]);
  if (!names.length) throw new Error("Planilha sem abas legiveis.");
  // Prefere aba BASE_COMERCIAL; senao a primeira aba com cabecalho comercial.
  const ordered = [...names].sort((a, b) => Number(b.toUpperCase() === "BASE_COMERCIAL") - Number(a.toUpperCase() === "BASE_COMERCIAL"));
  let fallback: SpreadsheetPreview | null = null;
  for (const sheetName of ordered) {
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[sheetName], { header: 1, defval: null, raw: true }) as unknown[][];
    const preview = previewFromMatrix(matrix, sheetName, names.length);
    if (preview.hasCommercialHeaders) return preview;
    fallback ??= preview;
  }
  return fallback ?? { headers: [], rowCount: 0, sheetName: names[0], sheetCount: names.length, hasCommercialHeaders: false };
}

export function isSupportedSpreadsheetFile(file: File): boolean {
  return /\.(csv|txt|xlsx|xls|xlsm|xlsb|ods)$/i.test(file.name);
}
