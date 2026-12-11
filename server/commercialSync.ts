import type { CommercialSnapshot, Channel, SellerType } from "../client/src/lib/commercial";

export const COMMERCIAL_SHEET_ID = "12h0nbn7HACJO1koLsS-Ch1dOTCc21w_7ZsLRU73eH8M";
export const COMMERCIAL_SHEET_NAME = "BASE_COMERCIAL";

const REQUIRED_COLUMNS = ["competencia", "canal", "vendedor", "volume_kg", "valor_brl"] as const;
const MONTH_NAMES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

type CommercialRow = Record<string, string>;

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field || row.length) {
    row.push(field);
    if (row.some((value) => value.trim())) rows.push(row);
  }
  return rows;
}

function parseNumber(value: string | undefined): number {
  if (!value) return 0;
  const normalized = value.trim().replace(/\s/g, "").replace(/\./g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

function channel(value: string | undefined): Channel | null {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "varejo") return "Varejo";
  if (normalized === "atacado") return "Atacado";
  return null;
}

function sellerType(value: string | undefined): SellerType {
  return value?.trim().toLowerCase() === "representante" ? "Representante" : "Interno";
}

function cleanSellerName(value: string): string {
  return value.replace(/^(VARE|VARC|VCORP|ATF|ATR|CMP)\s*-\s*/i, "").trim();
}

function monthLabel(competencia: string): string {
  const month = Number(competencia.slice(5, 7));
  return MONTH_NAMES[month - 1] ?? competencia;
}

function rowsFromCsv(text: string): CommercialRow[] {
  const parsed = parseCsv(text);
  if (parsed.length < 2) throw new Error("A aba BASE_COMERCIAL está vazia.");
  const headers = parsed[0].map((header) => header.trim().toLowerCase());
  const missing = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length) throw new Error(`Campos obrigatórios ausentes: ${missing.join(", ")}`);

  return parsed.slice(1).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index]?.trim() ?? ""])));
}

export async function fetchCommercialRows(): Promise<CommercialRow[]> {
  const url = `https://docs.google.com/spreadsheets/d/${COMMERCIAL_SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(COMMERCIAL_SHEET_NAME)}`;
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`Não foi possível ler a planilha comercial (${response.status}).`);
  return rowsFromCsv(await response.text());
}

export function buildCommercialSnapshot(rows: CommercialRow[]): CommercialSnapshot {
  if (!rows.length) throw new Error("A planilha comercial não possui linhas válidas.");

  const channels = new Map<Channel, {
    volume: number;
    value: number;
    previousYear: number;
    margin1: number;
    margin2: number;
    targetValue: number;
    targetVolume: number;
    count: number;
  }>();
  const sellers = new Map<string, {
    name: string;
    region: string;
    channel: Channel;
    sellerType: SellerType;
    volume: number;
    value: number;
    previousYear: number;
    margin1: number;
    margin2: number;
    targetValue: number;
    targetVolume: number;
  }>();
  const monthly = new Map<string, { value: number; previousYear: number; margin1: number; margin2: number; volume: number; count: number }>();
  const regions = new Map<string, { sales: number; potential: number; cities: Map<string, number> }>();
  let latestCompetencia = "";

  for (const row of rows) {
    const rowChannel = channel(row.canal);
    const volume = parseNumber(row.volume_kg) / 1000;
    const value = parseNumber(row.valor_brl);
    const competencia = row.competencia?.trim();
    if (!rowChannel || !row.vendedor?.trim() || !competencia || (!volume && !value)) continue;

    latestCompetencia = competencia > latestCompetencia ? competencia : latestCompetencia;
    const channelSummary = channels.get(rowChannel) ?? {
      volume: 0,
      value: 0,
      previousYear: 0,
      margin1: 0,
      margin2: 0,
      targetValue: 0,
      targetVolume: 0,
      count: 0,
    };
    channelSummary.volume += volume;
    channelSummary.value += value;
    channelSummary.previousYear += parseNumber(row.previous_year_value_brl);
    channelSummary.margin1 += parseNumber(row.margin1_brl);
    channelSummary.margin2 += parseNumber(row.margin2_brl);
    channelSummary.targetValue += parseNumber(row.meta_brl);
    channelSummary.targetVolume += parseNumber(row.meta_kg) / 1000;
    channelSummary.count += 1;
    channels.set(rowChannel, channelSummary);

    const sellerKey = `${rowChannel}|${row.vendedor.trim().toLowerCase()}`;
    const seller = sellers.get(sellerKey) ?? {
      name: cleanSellerName(row.vendedor),
      region: row.regiao?.trim() || "Sem região",
      channel: rowChannel,
      sellerType: sellerType(row.tipo_vendedor),
      volume: 0,
      value: 0,
      previousYear: 0,
      margin1: 0,
      margin2: 0,
      targetValue: 0,
      targetVolume: 0,
    };
    seller.volume += volume;
    seller.value += value;
    seller.previousYear += parseNumber(row.previous_year_value_brl);
    seller.margin1 += parseNumber(row.margin1_brl);
    seller.margin2 += parseNumber(row.margin2_brl);
    seller.targetValue += parseNumber(row.meta_brl);
    seller.targetVolume += parseNumber(row.meta_kg) / 1000;
    sellers.set(sellerKey, seller);

    const month = monthly.get(competencia) ?? { value: 0, previousYear: 0, margin1: 0, margin2: 0, volume: 0, count: 0 };
    month.value += value;
    month.previousYear += parseNumber(row.previous_year_value_brl);
    month.margin1 += parseNumber(row.margin1_brl);
    month.margin2 += parseNumber(row.margin2_brl);
    month.volume += volume;
    month.count += 1;
    monthly.set(competencia, month);

    const regionName = row.regiao?.trim();
    const population = parseNumber(row.populacao);
    const consumption = parseNumber(row.consumo_aco_kg_capita);
    if (regionName && population && consumption) {
      const region = regions.get(regionName) ?? { sales: 0, potential: 0, cities: new Map<string, number>() };
      region.sales += value;
      if (row.cidade?.trim()) {
        const city = row.cidade.trim();
        region.cities.set(city, population * consumption);
      }
      regions.set(regionName, region);
    }
  }

  if (!channels.size) throw new Error("Nenhuma linha comercial válida foi encontrada.");

  const summaries = (["Varejo", "Atacado"] as const).flatMap((name) => {
    const summary = channels.get(name);
    if (!summary) return [];
    return [{
      channel: name,
      volume: summary.volume,
      value: summary.value,
      margin1: summary.value ? (summary.margin1 / summary.value) * 100 : 0,
      margin2: summary.value ? (summary.margin2 / summary.value) * 100 : 0,
      previousYear: summary.previousYear ? ((summary.value / summary.previousYear) - 1) * 100 : 0,
      targetPercent: summary.targetValue
        ? (summary.value / summary.targetValue) * 100
        : summary.targetVolume
          ? (summary.volume / summary.targetVolume) * 100
          : 0,
      averagePrice: summary.volume ? summary.value / summary.volume : 0,
      ticket: summary.count ? summary.value / summary.count : 0,
    }];
  });

  const monthlyRows = [...monthly.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([competencia, values]) => ({
      month: monthLabel(competencia),
      value: values.value,
      previousYear: values.previousYear,
      margin1: values.value ? (values.margin1 / values.value) * 100 : 0,
      margin2: values.value ? (values.margin2 / values.value) * 100 : 0,
      averagePrice: values.volume ? values.value / values.volume : 0,
      ticket: values.count ? values.value / values.count : 0,
    }));

  return {
    updatedAt: new Date().toISOString(),
    period: latestCompetencia ? `${latestCompetencia.slice(5, 7)}/${latestCompetencia.slice(0, 4)}` : "Período não informado",
    summaries,
    sellers: [...sellers.values()]
      .sort((a, b) => b.value - a.value)
      .map((seller) => ({
        ...seller,
        averagePrice: seller.volume ? seller.value / seller.volume : 0,
        targetPercent: seller.targetValue
          ? (seller.value / seller.targetValue) * 100
          : seller.targetVolume
            ? (seller.volume / seller.targetVolume) * 100
            : 0,
      })),
    monthly: monthlyRows,
    regions: [...regions.entries()].map(([region, values]) => {
      const potential = [...values.cities.values()].reduce((sum, value) => sum + value, 0);
      return {
        region,
        sales: values.sales,
        potential,
        share: potential ? (values.sales / potential) * 100 : 0,
        cities: values.cities.size,
      };
    }),
  };
}
