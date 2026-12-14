import type { CommercialSnapshot, Channel, SellerType } from "../client/src/lib/commercial";

export const COMMERCIAL_SHEET_ID = "12h0nbn7HACJO1koLsS-Ch1dOTCc21w_7ZsLRU73eH8M";
export const COMMERCIAL_SHEET_NAME = "BASE_COMERCIAL";

const REQUIRED_COLUMNS = ["competencia", "canal", "vendedor", "volume_kg", "valor_brl"] as const;
const MONTH_NAMES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

// Números por competência (mês): o mesmo vendedor pode ter várias linhas no mês
// (por cidade/família/pedido), mas a META e o comparativo do ano anterior são
// valores de nível de mês/vendedor — somá-los por linha inflaria os percentuais.
// Por isso meta e previous_year são lidos uma única vez por (canal, vendedor,
// competência); summaries fazem o mesmo por (canal, competência) na hora de
// somar os vendedores. Ver docs/relatorio-cruzamento-dados.md.
type CompetenciaKey = string;
function competenciaKey(canal: Channel, vendedor: string, competencia: string): CompetenciaKey {
  return `${canal}|${vendedor.toLowerCase()}|${competencia}`;
}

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

export type FactLike = {
  competencia: string;
  data_venda?: string;
  canal: string;
  tipo_vendedor?: string;
  vendedor: string;
  regiao?: string;
  cidade?: string;
  volume_kg?: string;
  valor_brl?: string;
  margin1_brl?: string;
  margin2_brl?: string;
  meta_kg?: string;
  meta_brl?: string;
  fonte_tipo?: string;
};

/** Funde fatos persistidos (venda/margem/meta) nas linhas do snapshot, sem somar venda duas vezes. */
export function mergeFactsIntoRows(baseRows: CommercialRow[], facts: FactLike[]): CommercialRow[] {
  if (!facts.length) return baseRows;
  const hasSale = facts.some((f) => f.fonte_tipo === "sale");
  // Venda persistida (Produção/NF) tem prioridade sobre a BASE quando existe.
  const saleRows: CommercialRow[] = hasSale
    ? []
    : baseRows;
  const out: CommercialRow[] = [...saleRows];
  for (const f of facts) {
    if (f.fonte_tipo === "sale" || f.fonte_tipo === "base") {
      out.push({
        competencia: f.competencia,
        data_venda: f.data_venda ?? "",
        canal: f.canal,
        tipo_vendedor: f.tipo_vendedor ?? "",
        vendedor: f.vendedor,
        regiao: f.regiao ?? "",
        cidade: f.cidade ?? "",
        volume_kg: f.volume_kg ?? "",
        valor_brl: f.valor_brl ?? "",
        margin1_brl: f.margin1_brl ?? "",
        margin2_brl: f.margin2_brl ?? "",
        meta_kg: f.meta_kg ?? "",
        meta_brl: f.meta_brl ?? "",
      });
    }
  }
  // Margem e meta entram como linhas-âncora (volume/valor zero não somam; meta/margem são lidas por vendedor).
  for (const f of facts) {
    if (f.fonte_tipo === "margin" || f.fonte_tipo === "target") {
      out.push({
        competencia: f.competencia,
        canal: f.canal,
        tipo_vendedor: f.tipo_vendedor ?? "",
        vendedor: f.vendedor,
        regiao: f.regiao ?? "",
        cidade: f.cidade ?? "",
        volume_kg: "0",
        valor_brl: "0",
        margin1_brl: f.margin1_brl ?? "",
        margin2_brl: f.margin2_brl ?? "",
        meta_kg: f.meta_kg ?? "",
        meta_brl: f.meta_brl ?? "",
        _anchor: f.fonte_tipo,
      } as CommercialRow);
    }
  }
  return out;
}

export function buildCommercialSnapshot(rows: CommercialRow[]): CommercialSnapshot {
  if (!rows.length) throw new Error("A planilha comercial não possui linhas válidas.");

  // Meta/comparativo por (canal, vendedor, competência): lidos uma única vez
  // por mês/vendedor (ver cabeçalho do arquivo). O restante continua por linha.
  const levelSeen = new Set<CompetenciaKey>();
  const levelKey = (canal: Channel, vendedor: string, competencia: string) => competenciaKey(canal, vendedor, competencia);

  const channels = new Map<Channel, {
    volume: number;
    value: number;
    mtdVolume: number;
    mtdValue: number;
    margin2Month: number;
    hasMargin2Month: boolean;
    previousYear: number;
    margin1: number;
    margin2: number;
    targetValue: number;
    targetVolume: number;
    yearTargetValue: number;
    yearTargetVolume: number;
    yearTargetMonths: Set<string>;
    monthTargetValue: number;
    monthTargetVolume: number;
    monthTargetCompetencia: string;
    hasPreviousYear: boolean;
    hasMargin1: boolean;
    hasMargin2: boolean;
    hasTargetValue: boolean;
    hasTargetVolume: boolean;
    count: number;
  }>();
  const sellers = new Map<string, {
    name: string;
    region: string;
    channel: Channel;
    sellerType: SellerType;
    volume: number;
    value: number;
    mtdVolume: number;
    mtdValue: number;
    margin2Month: number;
    hasMargin2Month: boolean;
    previousYear: number;
    margin1: number;
    margin2: number;
    targetValue: number;
    targetVolume: number;
    yearTargetValue: number;
    yearTargetVolume: number;
    yearTargetMonths: Set<string>;
    monthTargetValue: number;
    monthTargetVolume: number;
    monthTargetCompetencia: string;
    seenTargetCompetencias: Set<string>;
    hasPreviousYear: boolean;
    hasMargin1: boolean;
    hasMargin2: boolean;
    hasTargetValue: boolean;
    hasTargetVolume: boolean;
  }>();
  const monthly = new Map<string, {
    value: number;
    previousYear: number;
    margin1: number;
    margin2: number;
    volume: number;
    count: number;
    hasPreviousYear: boolean;
    hasMargin1: boolean;
    hasMargin2: boolean;
  }>();
  const regions = new Map<string, { sales: number; potential: number; cities: Map<string, number> }>();
  // Mês corrente = maior competência presente na carga (independe da ordem das linhas).
  let latestCompetencia = "";
  for (const row of rows) {
    const c = row.competencia?.trim() ?? "";
    if (c > latestCompetencia) latestCompetencia = c;
  }

  for (const row of rows) {
    const rowChannel = channel(row.canal);
    const volume = parseNumber(row.volume_kg) / 1000;
    const value = parseNumber(row.valor_brl);
    const competencia = row.competencia?.trim();
    const isAnchor = "_anchor" in row && !!row._anchor;
    if (!rowChannel || !row.vendedor?.trim() || !competencia) continue;
    const hasAnchorData = parseNumber(row.meta_kg) > 0 || parseNumber(row.meta_brl) > 0
      || parseNumber(row.margin1_brl) > 0 || parseNumber(row.margin2_brl) > 0;
    if (!volume && !value && !hasAnchorData) continue;

    latestCompetencia = competencia > latestCompetencia ? competencia : latestCompetencia;
    const channelSummary = channels.get(rowChannel) ?? {
      volume: 0,
      value: 0,
      mtdVolume: 0,
      mtdValue: 0,
      margin2Month: 0,
      hasMargin2Month: false,
      previousYear: 0,
      margin1: 0,
      margin2: 0,
      targetValue: 0,
      targetVolume: 0,
      yearTargetValue: 0,
      yearTargetVolume: 0,
      yearTargetMonths: new Set<string>(),
      monthTargetValue: 0,
      monthTargetVolume: 0,
      monthTargetCompetencia: "",
      hasPreviousYear: false,
      hasMargin1: false,
      hasMargin2: false,
      hasTargetValue: false,
      hasTargetVolume: false,
      count: 0,
    };
    channelSummary.volume += volume;
    channelSummary.value += value;
    const previousYearRaw = parseNumber(row.previous_year_value_brl);
    // ^ dedup por mes/vendedor (hasLevelValue) logo abaixo: meta e
    //   previous_year nao somam por linha. (ver relatorio §4.1)
    const margin1 = parseNumber(row.margin1_brl);
    const margin2 = parseNumber(row.margin2_brl);
    const targetValueRaw = parseNumber(row.meta_brl);
    const targetVolumeRaw = parseNumber(row.meta_kg) / 1000;
    // Meta e comparativo são por mês/vendedor: na 2ª+ linha do mesmo vendedor
    // no mês eles entram como 0 (os summaries somam os vendedores uma vez por
    // mês; ver bloco dos sellers abaixo e docs/relatorio-cruzamento-dados.md).
    const level = levelKey(rowChannel, row.vendedor, competencia);
    // Meta/ano-anterior "por mes/vendedor": a 1a linha com o valor presente
    // consome a chave. Linha sem o valor (ex.: venda sem meta_kg) nao consome —
    // a linha-ancora de meta/target que vem depois continua sendo a unica leitura.
    const hasLevelValue = previousYearRaw > 0 || targetValueRaw > 0 || targetVolumeRaw > 0;
    const firstOfMonth = !levelSeen.has(level) && hasLevelValue;
    if (hasLevelValue) levelSeen.add(level);
    const previousYear = firstOfMonth ? previousYearRaw : 0;
    const targetValue = firstOfMonth ? targetValueRaw : 0;
    const targetVolume = firstOfMonth ? targetVolumeRaw : 0;
    channelSummary.previousYear += previousYear;
    channelSummary.margin1 += margin1;
    channelSummary.margin2 += margin2;
    channelSummary.hasPreviousYear ||= previousYear > 0;
    channelSummary.hasMargin1 ||= margin1 > 0;
    channelSummary.hasMargin2 ||= margin2 > 0;
    // Meta mensal: acumulado por vendedor/mes (targetValue ja dedupado por
    // vendedor acima). A variavel monthTarget* guarda so a competencia mais
    // recente (rotulo); o calculo usa yearTarget* (soma de todos os meses).
    if (competencia > (channelSummary.monthTargetCompetencia || "")) {
      channelSummary.monthTargetValue = targetValue;
      channelSummary.monthTargetVolume = targetVolume;
      channelSummary.monthTargetCompetencia = competencia;
    }
    // Meta anual do canal = soma das metas por vendedor/mes (targetValue ja
    // dedupado por vendedor acima; a 2a+ linha do mesmo vendedor entra zerada).
    // yearTargetMonths serve so de rotulo (competencia mais recente).
    channelSummary.yearTargetValue += targetValue;
    channelSummary.yearTargetVolume += targetVolume;
    channelSummary.yearTargetMonths.add(competencia);
    // targetValue/total do canal (a soma por vendedor/mes acima ja e o
    // denominador do % da meta anual; manter targetValue sincronizado).
    channelSummary.targetValue = channelSummary.yearTargetValue;
    channelSummary.targetVolume = channelSummary.yearTargetVolume;
    channelSummary.hasTargetValue ||= targetValue > 0 || channelSummary.yearTargetValue > 0;
    channelSummary.hasTargetVolume ||= targetVolume > 0 || channelSummary.yearTargetVolume > 0;
    channelSummary.count += 1;
    channels.set(rowChannel, channelSummary);

    const sellerKey = `${rowChannel}|${row.vendedor.trim().toLowerCase()}`;
    const seller = sellers.get(sellerKey) ?? {
      name: cleanSellerName(row.vendedor),
      region: row.regiao?.trim() || "Sem região",
      channel: rowChannel,
      sellerType: sellerType(row.tipo_vendedor),
      seenTargetCompetencias: new Set<string>(),
      volume: 0,
      value: 0,
      mtdVolume: 0,
      mtdValue: 0,
      margin2Month: 0,
      hasMargin2Month: false,
      previousYear: 0,
      margin1: 0,
      margin2: 0,
      targetValue: 0,
      targetVolume: 0,
      yearTargetValue: 0,
      yearTargetVolume: 0,
      yearTargetMonths: new Set<string>(),
      monthTargetValue: 0,
      monthTargetVolume: 0,
      monthTargetCompetencia: "",
      hasPreviousYear: false,
      hasMargin1: false,
      hasMargin2: false,
      hasTargetValue: false,
      hasTargetVolume: false,
    };
    seller.volume += volume;
    seller.value += value;
    // previousYear/target* já estão zerados nas linhas repetidas do mês
    // (firstOfMonth, acima) para não inflar % ano/mês nem o YoY do vendedor.
    seller.previousYear += previousYear;
    seller.margin1 += margin1;
    seller.margin2 += margin2;
    seller.hasPreviousYear ||= previousYear > 0;
    seller.hasMargin1 ||= margin1 > 0;
    seller.hasMargin2 ||= margin2 > 0;
    if ((targetValue > 0 || targetVolume > 0) && competencia >= (seller.monthTargetCompetencia || "")) {
      seller.monthTargetValue = targetValue;
      seller.monthTargetVolume = targetVolume;
      seller.monthTargetCompetencia = competencia;
    }
    if (!seller.yearTargetMonths.has(competencia)) {
      seller.yearTargetMonths.add(competencia);
      seller.yearTargetValue += targetValue;
      seller.yearTargetVolume += targetVolume;
    }
    if (competencia === latestCompetencia || !latestCompetencia) {
      seller.mtdVolume += volume;
      seller.mtdValue += value;
      seller.margin2Month += margin2;
      seller.hasMargin2Month ||= margin2 > 0;
    }
    seller.hasTargetValue ||= targetValue > 0 || seller.yearTargetValue > 0;
    seller.hasTargetVolume ||= targetVolume > 0 || seller.yearTargetVolume > 0;
    sellers.set(sellerKey, seller);

    const month = monthly.get(competencia) ?? {
      value: 0,
      previousYear: 0,
      margin1: 0,
      margin2: 0,
      volume: 0,
      count: 0,
      hasPreviousYear: false,
      hasMargin1: false,
      hasMargin2: false,
    };
    month.value += value;
    month.previousYear += previousYear;
    month.margin1 += margin1;
    month.margin2 += margin2;
    month.hasPreviousYear ||= previousYear > 0;
    month.hasMargin1 ||= margin1 > 0;
    month.hasMargin2 ||= margin2 > 0;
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
      margin1: summary.hasMargin1 && summary.value ? (summary.margin1 / summary.value) * 100 : null,
      margin2: summary.hasMargin2 && summary.value ? (summary.margin2 / summary.value) * 100 : null,
      previousYear: summary.hasPreviousYear ? ((summary.value / summary.previousYear) - 1) * 100 : null,
      targetPercent: summary.hasTargetValue
        ? (summary.value / summary.targetValue) * 100
        : summary.hasTargetVolume
          ? (summary.volume / summary.targetVolume) * 100
          : null,
      averagePrice: summary.volume ? summary.value / summary.volume : 0,
      ticket: summary.count ? summary.value / summary.count : 0,
    }];
  });

  const monthlyRows = [...monthly.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([competencia, values]) => ({
      month: monthLabel(competencia),
      value: values.value,
      previousYear: values.hasPreviousYear ? values.previousYear : null,
      margin1: values.hasMargin1 && values.value ? (values.margin1 / values.value) * 100 : null,
      margin2: values.hasMargin2 && values.value ? (values.margin2 / values.value) * 100 : null,
      averagePrice: values.volume ? values.value / values.volume : 0,
      ticket: values.count ? values.value / values.count : 0,
    }));

  return {
    updatedAt: new Date().toISOString(),
    period: latestCompetencia ? `${latestCompetencia.slice(5, 7)}/${latestCompetencia.slice(0, 4)}` : "Período não informado",
    summaries,
    sellers: [...sellers.values()]
      .sort((a, b) => b.value - a.value)
      .map((seller) => {
        const yearTargetPercent = seller.hasTargetValue && seller.yearTargetValue > 0
          ? (seller.value / seller.yearTargetValue) * 100
          : seller.hasTargetVolume && seller.yearTargetVolume > 0
            ? (seller.volume / seller.yearTargetVolume) * 100
            : null;
        const monthTargetPercent = seller.monthTargetValue > 0
          ? (seller.mtdValue / seller.monthTargetValue) * 100
          : seller.monthTargetVolume > 0
            ? (seller.mtdVolume / seller.monthTargetVolume) * 100
            : null;
        const {
          yearTargetValue: _ytv, yearTargetVolume: _ytvol, yearTargetMonths: _y,
          monthTargetValue: _mtv, monthTargetVolume: _mtvol, monthTargetCompetencia: _mc,
          seenTargetCompetencias: _seen, margin2Month: _m2m, hasMargin2Month: _h2m,
          targetValue: _tv, targetVolume: _tvol, hasTargetVolume: _htv, ...sellerOut
        } = seller;
        return {
          ...sellerOut,
          ytdVolume: seller.volume,
          ytdValue: seller.value,
          mtdVolume: seller.mtdVolume,
          mtdValue: seller.mtdValue,
          margin2Percent: seller.hasMargin2 && seller.value ? (seller.margin2 / seller.value) * 100 : null,
          margin2MonthPercent: seller.hasMargin2Month && seller.mtdValue ? (seller.margin2Month / seller.mtdValue) * 100 : null,
          averagePrice: seller.volume ? seller.value / seller.volume : 0,
          yearTargetPercent,
          monthTargetPercent,
          targetPercent: yearTargetPercent ?? monthTargetPercent,
        };
      }),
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
