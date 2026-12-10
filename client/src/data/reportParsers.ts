import { classifyRankingGroup } from "./analytics";
import { normalizeHeader, type NormalizedRow } from "./types";

type Matrix = unknown[][];

const MONTHS: Record<string, string> = {
  jan: "01", janeiro: "01",
  fev: "02", fevereiro: "02",
  mar: "03", marco: "03",
  abr: "04", abril: "04",
  mai: "05", maio: "05",
  jun: "06", junho: "06",
  jul: "07", julho: "07",
  ago: "08", agosto: "08",
  set: "09", setembro: "09",
  out: "10", outubro: "10",
  nov: "11", novembro: "11",
  dez: "12", dezembro: "12",
};

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function normalized(value: unknown) {
  return normalizeHeader(String(value ?? ""));
}

function numberValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  let result = value.trim().replace(/\s/g, "").replace(/[^\d,.-]/g, "");
  if (!result || result === "-" || result === "–") return null;
  const comma = result.lastIndexOf(",");
  const dot = result.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    result = comma > dot ? result.replace(/\./g, "").replace(",", ".") : result.replace(/,/g, "");
  } else if (comma >= 0) {
    result = result.replace(",", ".");
  } else if (/^-?\d{1,3}(?:\.\d{3})+$/.test(result)) {
    result = result.replace(/\./g, "");
  }
  const parsed = Number(result);
  return Number.isFinite(parsed) ? parsed : null;
}

function monthFromValue(value: unknown): string | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, "0")}`;
  }
  const source = String(value ?? "").trim();
  const iso = source.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])\b/);
  if (iso) return `${iso[1]}-${String(Number(iso[2])).padStart(2, "0")}`;
  const compact = source.match(/(20\d{2})(0[1-9]|1[0-2])(?:\d{2})?/);
  if (compact) return `${compact[1]}-${compact[2]}`;
  const date = source.match(/\b\d{1,2}[/-](\d{1,2})[/-](20\d{2})\b/);
  if (date) return `${date[2]}-${String(Number(date[1])).padStart(2, "0")}`;

  const plain = source.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const named = plain.match(/\b(janeiro|jan|fevereiro|fev|marco|mar|abril|abr|maio|mai|junho|jun|julho|jul|agosto|ago|setembro|set|outubro|out|novembro|nov|dezembro|dez)[\s/-]*(\d{2,4})\b/);
  if (!named) return null;
  const month = MONTHS[named[1]];
  const year = Number(named[2].length === 2 ? `20${named[2]}` : named[2]);
  return `${year}-${month}`;
}

function reportMonth(rows: Matrix, fileName: string): string {
  for (const row of rows.slice(0, 20)) {
    for (const value of row) {
      const month = monthFromValue(value);
      if (month) return month;
    }
  }
  const fileMonth = monthFromValue(fileName);
  if (fileMonth) return fileMonth;
  throw new Error("Não foi possível identificar o mês de referência do relatório.");
}

function isTotal(value: unknown) {
  const key = normalized(value);
  return key.includes("total") || key === "geral";
}

function channelName(group: ReturnType<typeof classifyRankingGroup>) {
  if (group === "retail") return "Varejo";
  if (group === "wholesale") return "Atacado";
  if (group === "representatives") return "Representantes";
  return "Outros canais";
}

export function parseSellerTargetReport(rows: Matrix, fileName: string): NormalizedRow[] {
  const headerIndex = rows.findIndex((row) => {
    for (let column = 0; column < row.length - 2; column++) {
      if (normalized(row[column]) === "regiao" &&
        normalized(row[column + 1]) === "vendedor" &&
        normalized(row[column + 2]) === "metaemkg") return true;
    }
    return false;
  });
  if (headerIndex < 0) throw new Error("Não encontrei os cabeçalhos Região, Vendedor e Meta em kg.");

  const blocks: Array<{ region: number; seller: number; target: number; channel: string }> = [];
  const header = rows[headerIndex];
  for (let column = 0; column < header.length - 2; column++) {
    if (normalized(header[column]) !== "regiao" ||
      normalized(header[column + 1]) !== "vendedor" ||
      normalized(header[column + 2]) !== "metaemkg") continue;
    const channel = rows.slice(0, headerIndex)
      .map((row) => text(row[column]))
      .find((value) => ["atacado", "varejo"].includes(normalized(value)));
    if (channel) blocks.push({ region: column, seller: column + 1, target: column + 2, channel });
  }
  if (blocks.length === 0) throw new Error("Não identifiquei as tabelas paralelas de metas por canal.");

  const month = reportMonth(rows, fileName);
  const parsed: NormalizedRow[] = [];
  const globalRow = rows[headerIndex + 1] ?? [];
  for (const block of blocks) {
    const globalWeightTarget = numberValue(globalRow[block.target]);
    if (globalWeightTarget !== null) {
      parsed.push({ month, channel: block.channel, globalWeightTarget });
    }

    let region = "";
    for (let rowIndex = headerIndex + 2; rowIndex < rows.length; rowIndex++) {
      const row = rows[rowIndex] ?? [];
      const regionValue = text(row[block.region]);
      if (regionValue && !["atacado", "varejo"].includes(normalized(regionValue))) region = regionValue;

      const seller = text(row[block.seller]);
      if (!seller || isTotal(seller)) continue;
      const target = numberValue(row[block.target]) ?? 0;
      parsed.push({
        month,
        channel: channelName(classifyRankingGroup(seller, block.channel)),
        seller,
        region: region || null,
        weightTarget: target,
      });
    }
  }
  if (parsed.length === 0) throw new Error("A planilha não contém metas globais ou metas por vendedor.");
  return parsed;
}

export function parseSellerMarginReport(rows: Matrix, fileName: string): NormalizedRow[] {
  const headerIndex = rows.findIndex((row) => {
    const labels = row.map(normalized);
    return labels.includes("mercado") && labels.includes("regiao") && labels.includes("vendedor");
  });
  if (headerIndex < 1) throw new Error("Não encontrei o cabeçalho Mercado, Região e Vendedor na aba escolhida.");

  const headers = rows[headerIndex].map(normalized);
  const groupHeaders: string[] = [];
  let currentGroup = "";
  for (const value of rows[headerIndex - 1] ?? []) {
    const candidate = normalized(value);
    if (candidate) currentGroup = candidate;
    groupHeaders.push(currentGroup);
  }

  const findHeader = (key: string) => headers.findIndex((header) => header === key);
  const findMetric = (group: (value: string) => boolean) => headers.findIndex((header, index) => header === "real" && group(groupHeaders[index] ?? ""));
  const marketColumn = findHeader("mercado");
  const regionColumn = findHeader("regiao");
  const sellerColumn = findHeader("vendedor");
  const groupColumn = findHeader("grupo");
  const revenueColumn = findMetric((value) => value.includes("receitaliquida"));
  const contributionColumn = findMetric((value) => value.includes("mciireposicao") && value.includes("rl"));
  const margin2Column = findMetric((value) => value.includes("mciiestoque") && value.includes("rl"));
  if ([marketColumn, regionColumn, sellerColumn, revenueColumn, contributionColumn, margin2Column].some((column) => column < 0)) {
    throw new Error("Não encontrei Receita líquida, MCII Reposição (%/RL) e MCII Estoque (%/RL) na aba escolhida.");
  }

  const month = reportMonth(rows, fileName);
  const dataRows = rows.slice(headerIndex + 1);
  const scalePercent = (column: number) => {
    const values = dataRows.map((row) => numberValue(row[column])).filter((value): value is number => value !== null);
    const fractionCount = values.filter((value) => Math.abs(value) <= 1).length;
    return values.length > 0 && fractionCount / values.length >= 0.8 ? 100 : 1;
  };
  const contributionScale = scalePercent(contributionColumn);
  const margin2Scale = scalePercent(margin2Column);
  const parsed: NormalizedRow[] = [];
  let market = "";
  let region = "";
  let seller = "";

  dataRows.forEach((row) => {
    const marketValue = text(row[marketColumn]);
    if (marketValue) {
      if (isTotal(marketValue)) {
        market = "";
        region = "";
        seller = "";
        return;
      }
      if (normalized(marketValue) !== normalized(market)) {
        market = marketValue;
        region = "";
        seller = "";
      }
    }

    const regionValue = text(row[regionColumn]);
    if (regionValue) {
      if (isTotal(regionValue)) {
        seller = "";
        return;
      }
      if (normalized(regionValue) !== normalized(region)) {
        region = regionValue;
        seller = "";
      }
    }

    const sellerValue = text(row[sellerColumn]);
    if (sellerValue) {
      if (isTotal(sellerValue)) {
        seller = "";
        return;
      }
      seller = sellerValue;
    }
    if (!seller || (groupColumn >= 0 && isTotal(row[groupColumn]))) return;

    const netRevenue = numberValue(row[revenueColumn]);
    const contributionPct = numberValue(row[contributionColumn]);
    const margin2Pct = numberValue(row[margin2Column]);
    if (netRevenue === null && contributionPct === null && margin2Pct === null) return;
    parsed.push({
      month,
      channel: market || null,
      seller,
      region: region || null,
      netRevenue,
      contributionPct: contributionPct === null ? null : contributionPct * contributionScale,
      margin2Pct: margin2Pct === null ? null : margin2Pct * margin2Scale,
    });
  });

  if (parsed.length === 0) throw new Error("A aba escolhida não contém registros de margem por vendedor.");
  return parsed;
}
