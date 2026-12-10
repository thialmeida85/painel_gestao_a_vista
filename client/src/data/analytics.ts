import type { DatasetKind, ImportedDataset, NormalizedRow } from "@/data/types";
import { normalizeCustomerKey, normalizeKey } from "@/data/types";

export interface MonthlyPoint {
  month: string;
  label: string;
  revenue: number | null;
  previousRevenue: number | null;
  weight: number | null;
  previousWeight: number | null;
  contributionPct: number | null;
  previousContributionPct: number | null;
  margin2Pct: number | null;
  previousMargin2Pct: number | null;
}

export interface RankingRow {
  seller: string;
  region: string;
  channel: string;
  revenue: number;
  weight: number;
  targetRevenue: number | null;
  targetWeight: number | null;
  marginPct: number | null;
}

export interface InactiveClient {
  id: string;
  name: string;
  seller: string;
  region: string;
  days: number | null;
  band: string;
  creditLimit: number;
  hasCredit: boolean;
  hasPhone: boolean;
  segment: string;
  sellerType: string;
}

export interface DashboardModel {
  month: string;
  latestDataMonth: string | null;
  importedAt: string | null;
  hasSales: boolean;
  revenue: number | null;
  weight: number | null;
  ticketAverage: number | null;
  pricePerKg: number | null;
  targetRevenue: number | null;
  targetWeight: number | null;
  contributionPct: number | null;
  margin2Pct: number | null;
  months: string[];
  positivityPct: number | null;
  positiveCustomers: number;
  activePortfolio: number | null;
  orderCount: number;
  channelTotals: Array<{ channel: string; revenue: number; weight: number; targetRevenue: number | null; targetWeight: number | null }>;
  quotes: {
    count: number | null;
    converted: number | null;
    openCount: number | null;
    openValue: number | null;
    conversionPct: number | null;
    averageDays: number | null;
    basis: string;
    hasQuotes: boolean;
  };
  visits: { count: number | null; target: number | null; byRegion: Array<{ region: string; count: number; target: number | null }> };
  nps: { score: number | null; total: number; promoters: number; neutrals: number; detractors: number; byRegion: Array<{ region: string; score: number; total: number }> };
  rankings: RankingRow[];
  daily: Array<{ day: string; revenue: number; cumulative: number; target: number | null }>;
  monthly: MonthlyPoint[];
  inactivity: Array<{ band: string; count: number; creditLimit: number; approvedCreditCount: number }>;
  inactiveClients: InactiveClient[];
  inactiveSummary: {
    noPurchaseCount: number;
    inactiveCount: number;
    actionablePhonePct: number | null;
    approvedCreditCount: number;
    clientFinalCount: number;
    topSegments: Array<{ segment: string; count: number }>;
    bySellerType: Array<{ sellerType: string; count: number }>;
  };
  reactivated: {
    count: number | null;
    recoveredRevenue: number | null;
    ticketAverage: number | null;
    ratePct: number | null;
    byBand: Array<{ band: string; count: number }>;
    bySeller: Array<{ seller: string; count: number; revenue: number }>;
  };
  missing: string[];
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MONTH_NUMBERS: Record<string, number> = {
  jan: 1, janeiro: 1, fev: 2, fevereiro: 2, mar: 3, marco: 3, abr: 4, abril: 4,
  mai: 5, maio: 5, jun: 6, junho: 6, jul: 7, julho: 7, ago: 8, agosto: 8,
  set: 9, setembro: 9, out: 10, outubro: 10, nov: 11, novembro: 11, dez: 12, dezembro: 12,
};
const INACTIVITY_BANDS = ["60–90 dias", "91–120 dias", "121–180 dias", "Acima de 180 dias"];
const CHANNELS: Array<{ group: RankingGroup; channel: string }> = [
  { group: "retail", channel: "Varejo" },
  { group: "wholesale", channel: "Atacado" },
  { group: "representatives", channel: "Representantes" },
  { group: "other", channel: "Outros canais" },
];

function read(row: NormalizedRow | undefined, field: string) {
  const value = row?.[field];
  return value === null || value === undefined ? "" : String(value).trim();
}

function normalizeText(value: unknown) {
  return normalizeKey(value).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function customerKey(row: NormalizedRow) {
  const id = normalizeCustomerKey(read(row, "customerId"));
  return id ? `id:${id}` : `name:${normalizeText(read(row, "customer"))}`;
}

export function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  let normalized = value.trim().replace(/\s/g, "").replace(/[^\d,.-]/g, "");
  if (!normalized || normalized === "-" || normalized === "–") return null;
  const comma = normalized.lastIndexOf(",");
  const dot = normalized.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    normalized = comma > dot ? normalized.replace(/\./g, "").replace(",", ".") : normalized.replace(/,/g, "");
  } else if (comma >= 0) {
    normalized = normalized.replace(",", ".");
  } else if (/^-?\d{1,3}(?:\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, "");
  }
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

export function parseDate(value: unknown): Date | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value;
  if (typeof value === "number" && Number.isFinite(value)) {
    const wholeDays = Math.floor(value);
    const fraction = value - wholeDays;
    const utcDate = new Date(Date.UTC(1899, 11, 30) + wholeDays * 86_400_000);
    const time = Math.round(fraction * 86_400_000);
    const date = new Date(
      utcDate.getUTCFullYear(),
      utcDate.getUTCMonth(),
      utcDate.getUTCDate(),
      Math.floor(time / 3_600_000),
      Math.floor(time / 60_000) % 60,
      Math.floor(time / 1000) % 60,
      time % 1000,
    );
    return Number.isFinite(date.getTime()) ? date : null;
  }
  if (typeof value !== "string" || !value.trim()) return null;
  const text = value.trim();
  const isoDate = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/);
  if (isoDate) {
    const date = new Date(Number(isoDate[1]), Number(isoDate[2]) - 1, Number(isoDate[3]));
    return Number.isFinite(date.getTime()) ? date : null;
  }
  const br = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (br) {
    const year = Number(br[3].length === 2 ? `20${br[3]}` : br[3]);
    const date = new Date(year, Number(br[2]) - 1, Number(br[1]), Number(br[4] ?? 0), Number(br[5] ?? 0), Number(br[6] ?? 0));
    return Number.isFinite(date.getTime()) ? date : null;
  }
  const iso = new Date(text);
  return Number.isFinite(iso.getTime()) ? iso : null;
}

export function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function dateKey(date: Date) {
  return `${monthKey(date)}-${String(date.getDate()).padStart(2, "0")}`;
}

function monthFromValue(value: unknown) {
  const text = String(value ?? "").trim();
  const iso = text.match(/^(\d{4})[-/](\d{1,2})/);
  if (iso) return `${iso[1]}-${String(Number(iso[2])).padStart(2, "0")}`;
  const compact = text.match(/^(20\d{2})(0[1-9]|1[0-2])$/);
  if (compact) return `${compact[1]}-${compact[2]}`;
  const plain = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const named = plain.match(/\b(janeiro|jan|fevereiro|fev|marco|mar|abril|abr|maio|mai|junho|jun|julho|jul|agosto|ago|setembro|set|outubro|out|novembro|nov|dezembro|dez)[\s/-]*(\d{2,4})\b/);
  if (named) {
    const year = Number(named[2].length === 2 ? `20${named[2]}` : named[2]);
    return `${year}-${String(MONTH_NUMBERS[named[1]]).padStart(2, "0")}`;
  }
  const parsed = parseDate(value);
  return parsed ? monthKey(parsed) : null;
}

function startOfMonth(key: string) {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1);
}

function shiftMonth(key: string, offset: number) {
  const date = startOfMonth(key);
  date.setMonth(date.getMonth() + offset);
  return monthKey(date);
}

function formatMonth(key: string) {
  const date = startOfMonth(key);
  return `${MONTHS[date.getMonth()]} ${String(date.getFullYear()).slice(-2)}`;
}

export type RankingGroup = "retail" | "wholesale" | "representatives" | "other";

export function classifyRankingGroup(seller: string, _channel = ""): RankingGroup {
  const prefix = normalizeText(seller.split(/[\s–—-]+/, 1)[0]);
  if (["vare", "vcorp", "varext", "varc"].includes(prefix)) return "retail";
  if (prefix === "atf") return "wholesale";
  if (prefix === "atr") return "representatives";
  return "other";
}

function groupFromChannel(value: string): RankingGroup | null {
  const key = normalizeText(value);
  if (key === "varejo") return "retail";
  if (key === "atacado") return "wholesale";
  if (key.includes("represent")) return "representatives";
  if (key.includes("outro")) return "other";
  return null;
}

function datasetRows(datasets: Partial<Record<DatasetKind, ImportedDataset>>, kind: DatasetKind) {
  return datasets[kind]?.rows ?? [];
}

function sumField(rows: NormalizedRow[], field: string) {
  const values = rows.map((row) => toNumber(row[field])).filter((value): value is number => value !== null);
  return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
}

function numberValue(row: NormalizedRow, field: string) {
  return toNumber(row[field]);
}

function daysFromInactiveRow(row: NormalizedRow) {
  const rawLabel = read(row, "inactiveBand");
  const label = normalizeText(rawLabel);
  if (label.includes("semvenda")) return null;
  const numeric = numberValue(row, "inactiveDays");
  if (numeric !== null) return Math.max(0, numeric);
  if (label.includes("6090")) return 75;
  if (label.includes("91120")) return 105;
  if (label.includes("121180")) return 150;
  if (label.includes("acimade180") || label.includes("acima180") || label.includes("mais180") || label.includes("180diasacima") || rawLabel.includes("+180")) return 181;
  return null;
}

function classifyInactivity(days: number | null) {
  if (days === null) return "Sem venda";
  if (days < 60) return "Até 59 dias";
  if (days <= 90) return INACTIVITY_BANDS[0];
  if (days <= 120) return INACTIVITY_BANDS[1];
  if (days <= 180) return INACTIVITY_BANDS[2];
  return INACTIVITY_BANDS[3];
}

function isTotal(value: unknown) {
  const key = normalizeText(value);
  return key.includes("total") || key === "geral";
}

function isCancelledOrReturned(status: string) {
  const value = normalizeText(status);
  return value.includes("cancel") || value.includes("devol") || value.includes("estorn") || value.includes("retorn");
}

function billedSales(rows: NormalizedRow[]) {
  const seen = new Set<string>();
  const result: NormalizedRow[] = [];
  rows.forEach((row, index) => {
    const invoice = read(row, "invoiceId");
    const revenue = numberValue(row, "revenue");
    if (!invoice || revenue === null || revenue <= 0 || isCancelledOrReturned(read(row, "status"))) return;
    const order = read(row, "orderId");
    const item = read(row, "itemId");
    if (order && item) {
      const key = [order, invoice, item].map((value) => normalizeKey(value)).join("|");
      if (seen.has(key)) return;
      seen.add(key);
    } else {
      const fallbackKey = `row:${index}`;
      if (seen.has(fallbackKey)) return;
      seen.add(fallbackKey);
    }
    result.push(row);
  });
  return result;
}

function buildTargets(rows: NormalizedRow[], month: string) {
  const scoped = rows.filter((row) => monthFromValue(row.month) === month);
  return {
    scoped,
    revenueTarget: sumField(scoped, "revenueTarget"),
    weightTarget: sumField(scoped, "weightTarget"),
    visitTarget: sumField(scoped, "visitTarget"),
    activePortfolio: sumField(scoped, "activePortfolio"),
    positivityTarget: sumField(scoped, "positivityTarget"),
  };
}

function buildSellerTargetMap(rows: NormalizedRow[], month: string) {
  const result = new Map<string, { seller: string; channel: string; region: string; weightTarget: number }>();
  for (const row of rows) {
    if (monthFromValue(row.month) !== month) continue;
    const seller = read(row, "seller");
    const key = normalizeKey(seller);
    if (!key || isTotal(seller)) continue;
    const weightTarget = numberValue(row, "weightTarget") ?? 0;
    result.set(key, {
      seller,
      channel: read(row, "channel"),
      region: read(row, "region"),
      weightTarget,
    });
  }
  return result;
}

function validPhone(value: string) {
  return value.replace(/\D/g, "").length >= 10;
}

function buildInactiveClients(rows: NormalizedRow[]) {
  const unique = new Map<string, InactiveClient>();
  rows.forEach((row, index) => {
    const days = daysFromInactiveRow(row);
    const rawId = normalizeCustomerKey(read(row, "customerId"));
    const name = read(row, "customer") || read(row, "customerId") || "Cliente sem nome";
    const key = rawId ? `id:${rawId}` : `name:${normalizeText(name) || `row:${index}`}`;
    const limit = numberValue(row, "creditLimit") ?? 0;
    const candidate: InactiveClient = {
      id: rawId || normalizeText(name) || `cliente-${index}`,
      name,
      seller: read(row, "seller") || "Sem vendedor",
      region: read(row, "region") || "Não Informada",
      days,
      band: classifyInactivity(days),
      creditLimit: limit,
      hasCredit: limit > 0,
      hasPhone: validPhone(read(row, "cellPhone")),
      segment: read(row, "segment") || "Não Informado",
      sellerType: read(row, "channel") || "OUTRO",
    };
    const current = unique.get(key);
    if (!current || (candidate.days !== null && (current.days === null || candidate.days < current.days))) unique.set(key, candidate);
  });
  return unique;
}

function normalizedInactiveDimension(clients: Map<string, InactiveClient>) {
  const byCustomer = new Map<string, InactiveClient>();
  for (const [key, client] of clients) {
    if (key.startsWith("id:")) byCustomer.set(key, client);
  }
  return byCustomer;
}

function marginRowsForMonth(rows: NormalizedRow[], month: string) {
  return rows.filter((row) => monthFromValue(row.month) === month && !isTotal(row.seller));
}

function weightedPercent(rows: NormalizedRow[], field: "contributionPct" | "margin2Pct") {
  const values = rows
    .map((row) => ({ revenue: numberValue(row, "netRevenue"), pct: numberValue(row, field) }))
    .filter((entry): entry is { revenue: number; pct: number } => entry.revenue !== null && entry.pct !== null);
  const denominator = values.reduce((sum, entry) => sum + entry.revenue, 0);
  return denominator ? values.reduce((sum, entry) => sum + entry.revenue * entry.pct, 0) / denominator : null;
}

function marginBySeller(rows: NormalizedRow[]) {
  const grouped = new Map<string, NormalizedRow[]>();
  for (const row of rows) {
    const key = normalizeKey(read(row, "seller"));
    if (!key) continue;
    const sellerRows = grouped.get(key) ?? [];
    sellerRows.push(row);
    grouped.set(key, sellerRows);
  }
  return new Map([...grouped].map(([key, sellerRows]) => [
    key,
    { contributionPct: weightedPercent(sellerRows, "contributionPct"), margin2Pct: weightedPercent(sellerRows, "margin2Pct") },
  ]));
}

function aggregateSalesByMonth(rows: NormalizedRow[]) {
  const aggregate = new Map<string, { revenue: number; weight: number }>();
  for (const row of rows) {
    const date = parseDate(row.date);
    if (!date) continue;
    const key = monthKey(date);
    const current = aggregate.get(key) ?? { revenue: 0, weight: 0 };
    current.revenue += numberValue(row, "revenue") ?? 0;
    current.weight += numberValue(row, "weight") ?? 0;
    aggregate.set(key, current);
  }
  return aggregate;
}

function aggregateMarginByMonth(rows: NormalizedRow[]) {
  const grouped = new Map<string, NormalizedRow[]>();
  for (const row of rows) {
    const key = monthFromValue(row.month);
    if (!key) continue;
    const monthRows = grouped.get(key) ?? [];
    monthRows.push(row);
    grouped.set(key, monthRows);
  }
  return new Map([...grouped].map(([key, monthRows]) => [
    key,
    { contributionPct: weightedPercent(monthRows, "contributionPct"), margin2Pct: weightedPercent(monthRows, "margin2Pct") },
  ]));
}

function isSuccessfulQuote(status: string) {
  const value = normalizeText(status);
  return value.includes("faturad") || value === "pedido";
}

function isOpenQuote(status: string) {
  const value = normalizeText(status);
  return value.includes("aberto") || value.includes("pendente") || value.includes("andamento");
}

function quoteStatusPriority(status: string) {
  const value = normalizeText(status);
  if (value.includes("faturad")) return 5;
  if (value === "pedido") return 4;
  if (isOpenQuote(status)) return 3;
  if (value.includes("perdid")) return 2;
  if (value.includes("cancel")) return 1;
  return 0;
}

function weekStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
}

function buildQuotes(rows: NormalizedRow[], month: string, imported: boolean): DashboardModel["quotes"] {
  if (!imported) {
    return { count: null, converted: null, openCount: null, openValue: null, conversionPct: null, averageDays: null, basis: "por cliente/semana", hasQuotes: false };
  }
  const scoped = rows.filter((row) => {
    const date = parseDate(row.date);
    return date !== null && monthKey(date) === month;
  });
  const groups = new Map<string, {
    id: string;
    customer: string;
    date: Date | null;
    orderDate: Date | null;
    value: number;
    status: string;
    statusPriority: number;
    converted: boolean;
    negotiationId: string;
  }>();

  scoped.forEach((row, index) => {
    const date = parseDate(row.date);
    const customer = normalizeCustomerKey(read(row, "customerId")) || normalizeText(read(row, "customer"));
    const time = read(row, "quoteTime");
    const fallbackId = customer && date && time ? `fallback:${customer}|${dateKey(date)}|${time}` : `row:${index}`;
    const id = read(row, "quoteId") || fallbackId;
    const current = groups.get(id) ?? {
      id,
      customer,
      date,
      orderDate: parseDate(row.orderDate),
      value: 0,
      status: "",
      statusPriority: -1,
      converted: false,
      negotiationId: "",
    };
    current.value += numberValue(row, "value") ?? 0;
    const status = read(row, "status");
    const priority = quoteStatusPriority(status);
    if (priority > current.statusPriority) {
      current.statusPriority = priority;
      current.status = status;
    }
    current.converted = current.converted || isSuccessfulQuote(status) || Boolean(read(row, "orderRef"));
    current.negotiationId = current.negotiationId || read(row, "negotiationId");
    const orderDate = parseDate(row.orderDate);
    if (orderDate && (!current.orderDate || orderDate < current.orderDate)) current.orderDate = orderDate;
    if (date && (!current.date || date < current.date)) current.date = date;
    if (!current.customer && customer) current.customer = customer;
    groups.set(id, current);
  });

  const quotes = [...groups.values()];
  const negotiations = new Map<string, boolean>();
  for (const quote of quotes) {
    const week = quote.date ? weekStart(quote.date) : null;
    const fallback = quote.customer && week
      ? `client:${quote.customer}|week:${monthKey(week)}-${String(week.getDate()).padStart(2, "0")}`
      : quote.id;
    const key = quote.negotiationId ? `explicit:${normalizeKey(quote.negotiationId)}` : fallback;
    negotiations.set(key, (negotiations.get(key) ?? false) || quote.converted);
  }
  const converted = quotes.filter((quote) => quote.converted).length;
  const openQuotes = quotes.filter((quote) => !quote.converted && isOpenQuote(quote.status));
  const elapsedDays = quotes
    .filter((quote) => quote.converted && quote.date && quote.orderDate)
    .map((quote) => Math.floor((quote.orderDate!.getTime() - quote.date!.getTime()) / 86_400_000))
    .filter((days) => days >= 0);
  const convertedNegotiations = [...negotiations.values()].filter(Boolean).length;
  const explicitNegotiationCount = quotes.filter((quote) => quote.negotiationId).length;
  return {
    count: quotes.length,
    converted,
    openCount: openQuotes.length,
    openValue: openQuotes.reduce((sum, quote) => sum + quote.value, 0),
    conversionPct: negotiations.size ? convertedNegotiations / negotiations.size * 100 : null,
    averageDays: elapsedDays.length ? elapsedDays.reduce((sum, days) => sum + days, 0) / elapsedDays.length : null,
    basis: explicitNegotiationCount ? "por negociação" : "por cliente/semana",
    hasQuotes: true,
  };
}

function isNpsRow(row: NormalizedRow) {
  const score = numberValue(row, "npsScore");
  const type = normalizeText(read(row, "eventType"));
  return score !== null && score >= 0 && score <= 10 && (type.includes("nps") || Boolean(read(row, "evaluationId")) || !type);
}

function validEventRows(rows: NormalizedRow[], month: string) {
  return rows.filter((row) => {
    const date = parseDate(row.date);
    return date !== null && monthKey(date) === month;
  });
}

function marginTotals(rows: NormalizedRow[], month: string) {
  const scoped = marginRowsForMonth(rows, month);
  return {
    rows: scoped,
    contributionPct: weightedPercent(scoped, "contributionPct"),
    margin2Pct: weightedPercent(scoped, "margin2Pct"),
  };
}

export function calculateDashboard(
  datasets: Partial<Record<DatasetKind, ImportedDataset>>,
  requestedMonth?: string,
): DashboardModel {
  const inactiveClientMap = buildInactiveClients(datasetRows(datasets, "inactive"));
  const inactiveByCustomer = normalizedInactiveDimension(inactiveClientMap);
  const salesRowsUnscoped = billedSales(datasetRows(datasets, "sales"));
  const salesDataset = datasets.sales;
  const monthKeys = [...new Set(salesRowsUnscoped.map((row) => {
    const date = parseDate(row.date);
    return date ? monthKey(date) : null;
  }).filter((value): value is string => Boolean(value)))].sort();
  const latestDataMonth = monthKeys.at(-1) ?? null;
  const month = requestedMonth && monthKeys.includes(requestedMonth)
    ? requestedMonth
    : latestDataMonth ?? monthFromValue(datasetRows(datasets, "sellerTargets")[0]?.month) ?? monthKey(new Date());

  const sellerTargetMap = buildSellerTargetMap(datasetRows(datasets, "sellerTargets"), month);
  const officialRegionBySeller = new Map<string, string>();
  for (const target of sellerTargetMap.values()) {
    if (target.region) officialRegionBySeller.set(normalizeKey(target.seller), target.region);
  }
  const resolveRegion = (seller: string, id: string, supplied: string) => {
    if (supplied) return supplied;
    const official = officialRegionBySeller.get(normalizeKey(seller));
    if (official) return official;
    const customerId = normalizeCustomerKey(id);
    const inactive = customerId ? inactiveByCustomer.get(`id:${customerId}`) : undefined;
    return inactive?.region || "Não Informada";
  };
  const salesRows: NormalizedRow[] = salesRowsUnscoped.map((row) => ({
    ...row,
    region: resolveRegion(read(row, "seller"), read(row, "customerId"), read(row, "region")),
  }));
  const currentSales: NormalizedRow[] = salesRows.filter((row) => {
    const date = parseDate(row.date);
    return date !== null && monthKey(date) === month;
  }).map((row) => ({
    ...row,
    region: resolveRegion(read(row, "seller"), read(row, "customerId"), read(row, "region")),
  }));

  const targetRows = datasetRows(datasets, "targets");
  const targets = buildTargets(targetRows, month);
  const hasOfficialWeightTargets = Boolean(datasets.sellerTargets);
  const marginDatasetRows = datasetRows(datasets, "margin");
  const margin = marginTotals(marginDatasetRows, month);
  const revenue = sumField(currentSales, "revenue");
  const weight = sumField(currentSales, "weight");
  const targetRevenue = targets.revenueTarget;
  const orderCount = new Set(currentSales.map((row) => read(row, "orderId")).filter(Boolean).map(normalizeKey)).size;
  const ticketAverage = orderCount > 0 && revenue !== null ? revenue / orderCount : null;
  const pricePerKg = revenue !== null && weight !== null && weight > 0 ? revenue / weight : null;
  const positiveCustomerKeys = new Set(currentSales
    .filter((row) => Boolean(read(row, "invoiceId")))
    .map(customerKey)
    .filter((key) => key !== "name:"));
  const positiveCustomers = positiveCustomerKeys.size;
  const positivityPct = targets.activePortfolio && targets.activePortfolio > 0
    ? positiveCustomers / targets.activePortfolio * 100
    : null;

  const sellerMap = new Map<string, RankingRow & { regions: Set<string> }>();
  const channelMap = new Map<RankingGroup, { revenue: number; weight: number }>();
  for (const group of CHANNELS) channelMap.set(group.group, { revenue: 0, weight: 0 });
  for (const row of currentSales) {
    const seller = read(row, "seller") || "Sem vendedor";
    const group = classifyRankingGroup(seller);
    const channel = CHANNELS.find((item) => item.group === group)!.channel;
    const channelTotal = channelMap.get(group)!;
    channelTotal.revenue += numberValue(row, "revenue") ?? 0;
    channelTotal.weight += numberValue(row, "weight") ?? 0;

    const sellerKey = normalizeKey(seller) || "SEM VENDEDOR";
    const officialTarget = sellerTargetMap.get(sellerKey);
    const ranking = sellerMap.get(sellerKey) ?? {
      seller,
      region: officialTarget?.region || "Não Informada",
      channel,
      revenue: 0,
      weight: 0,
      targetRevenue: null,
      targetWeight: officialTarget?.weightTarget ?? null,
      marginPct: null,
      regions: new Set<string>(),
    };
    ranking.revenue += numberValue(row, "revenue") ?? 0;
    ranking.weight += numberValue(row, "weight") ?? 0;
    if (read(row, "region") && read(row, "region") !== "Não Informada") ranking.regions.add(read(row, "region"));
    sellerMap.set(sellerKey, ranking);
  }

  const scopedTargets = targets.scoped;
  const targetRevenueByGroup = new Map<RankingGroup, number>();
  for (const row of scopedTargets) {
    const seller = read(row, "seller");
    const channel = read(row, "channel");
    const group = seller ? classifyRankingGroup(seller) : groupFromChannel(channel);
    const amount = numberValue(row, "revenueTarget");
    if (!group || amount === null) continue;
    targetRevenueByGroup.set(group, (targetRevenueByGroup.get(group) ?? 0) + amount);
    if (seller) {
      const ranking = sellerMap.get(normalizeKey(seller));
      if (ranking) ranking.targetRevenue = (ranking.targetRevenue ?? 0) + amount;
    }
  }

  const officialGlobalRows = datasetRows(datasets, "sellerTargets").filter((row) =>
    monthFromValue(row.month) === month && numberValue(row, "globalWeightTarget") !== null,
  );
  const globalTargetByChannel = new Map<string, number>();
  for (const row of officialGlobalRows) {
    const key = normalizeText(read(row, "channel"));
    globalTargetByChannel.set(key, numberValue(row, "globalWeightTarget") ?? 0);
  }
  const officialWeightTargetTotal = hasOfficialWeightTargets
    ? (sumField(officialGlobalRows, "globalWeightTarget") ?? sumField([...sellerTargetMap.values()].map((item) => ({ weightTarget: item.weightTarget })), "weightTarget"))
    : sumField(scopedTargets, "weightTarget");
  const targetForGroup = (group: RankingGroup) => {
    if (group === "retail" && globalTargetByChannel.has("varejo")) return globalTargetByChannel.get("varejo")!;
    if (group === "wholesale" && globalTargetByChannel.has("atacado")) return globalTargetByChannel.get("atacado")!;
    if (group === "representatives" && globalTargetByChannel.has("atacado")) return null;
    if (hasOfficialWeightTargets) {
      const sellerSum = [...sellerTargetMap.values()]
        .filter((target) => classifyRankingGroup(target.seller) === group)
        .reduce((sum, target) => sum + target.weightTarget, 0);
      return sellerSum || null;
    }
    return sumField(scopedTargets.filter((row) =>
      (read(row, "seller") ? classifyRankingGroup(read(row, "seller")) : groupFromChannel(read(row, "channel"))) === group,
    ), "weightTarget");
  };
  const channelTotals = CHANNELS.map(({ group, channel }) => {
    const totals = channelMap.get(group)!;
    return {
      channel,
      revenue: totals.revenue,
      weight: totals.weight,
      targetRevenue: targetRevenueByGroup.get(group) ?? null,
      targetWeight: targetForGroup(group),
    };
  });

  const currentMarginBySeller = marginBySeller(margin.rows);
  const rankings: RankingRow[] = [...sellerMap.entries()].map(([key, row]) => {
    const marginForSeller = currentMarginBySeller.get(key);
    const target = sellerTargetMap.get(key);
    const regions = row.regions;
    return {
      seller: row.seller,
      region: target?.region || (regions.size === 1 ? [...regions][0] : "Não Informada"),
      channel: row.channel,
      revenue: row.revenue,
      weight: row.weight,
      targetRevenue: row.targetRevenue,
      targetWeight: target?.weightTarget ?? row.targetWeight,
      marginPct: marginForSeller?.contributionPct ?? null,
    };
  }).sort((a, b) => b.revenue - a.revenue);

  const quotes = buildQuotes(datasetRows(datasets, "quotes"), month, Boolean(datasets.quotes));

  const inactiveClients = [...inactiveClientMap.values()];
  const inactivity = INACTIVITY_BANDS.map((band) => {
    const clients = inactiveClients.filter((client) => client.band === band);
    return {
      band,
      count: clients.length,
      creditLimit: clients.reduce((sum, client) => sum + client.creditLimit, 0),
      approvedCreditCount: clients.filter((client) => client.hasCredit).length,
    };
  });
  const inactiveEligible = inactiveClients.filter((client) => INACTIVITY_BANDS.includes(client.band));
  const segmentAliases: Array<[string, string[]]> = [
    ["Indústrias", ["industria", "industrial"]],
    ["Serralheiros", ["serralheiro", "serralheria"]],
    ["Construtoras", ["construtora", "construcao civil"]],
    ["Revendedores", ["revendedor", "revenda"]],
    ["Loja Mat. Const.", ["loja mat", "material de construcao", "mat construcao"]],
    ["Calheiros", ["calheiro", "calhas"]],
  ];
  const segmentCounts = new Map<string, number>();
  let clientFinalCount = 0;
  for (const client of inactiveEligible) {
    const segment = normalizeText(client.segment);
    if (segment.includes("clientefinal")) {
      clientFinalCount += 1;
      continue;
    }
    const canonical = segmentAliases.find(([, aliases]) => aliases.some((alias) => segment.includes(normalizeText(alias))) )?.[0];
    if (!canonical) continue;
    segmentCounts.set(canonical, (segmentCounts.get(canonical) ?? 0) + 1);
  }
  const sellerTypeCounts = new Map<string, number>();
  for (const client of inactiveEligible) {
    const normalizedType = normalizeText(client.sellerType);
    const canonical = ["especialista", "atacado", "construcaocivil", "outro"].find((type) => normalizedType.includes(type)) ?? "outro";
    const label = canonical === "construcaocivil" ? "CONSTRUÇÃO CIVIL" : canonical.toUpperCase();
    sellerTypeCounts.set(label, (sellerTypeCounts.get(label) ?? 0) + 1);
  }
  const inactiveSummary = {
    noPurchaseCount: inactiveClients.filter((client) => client.band === "Sem venda").length,
    inactiveCount: inactiveEligible.length,
    actionablePhonePct: inactiveEligible.length
      ? inactiveEligible.filter((client) => client.hasPhone).length / inactiveEligible.length * 100
      : null,
    approvedCreditCount: inactiveEligible.filter((client) => client.hasCredit).length,
    clientFinalCount,
    topSegments: [...segmentCounts.entries()].map(([segment, count]) => ({ segment, count })).sort((a, b) => b.count - a.count).slice(0, 6),
    bySellerType: [...sellerTypeCounts.entries()].map(([sellerType, count]) => ({ sellerType, count })).sort((a, b) => b.count - a.count),
  };

  const engagementRows: NormalizedRow[] = validEventRows(datasetRows(datasets, "engagement"), month).map((row) => ({
    ...row,
    region: resolveRegion(read(row, "seller"), read(row, "customerId"), read(row, "region")),
  }));
  const visitRows = engagementRows.filter((row) => {
    const type = normalizeText(read(row, "eventType"));
    return type.includes("visita") || Boolean(read(row, "visitId"));
  });
  const distinctVisits = new Map<string, NormalizedRow>();
  visitRows.forEach((row, index) => {
    const visitId = read(row, "visitId");
    const date = parseDate(row.date);
    const customer = customerKey(row);
    const key = visitId
      ? `id:${normalizeKey(visitId)}`
      : date && customer !== "name:"
        ? `fallback:${dateKey(date)}|${normalizeKey(read(row, "seller"))}|${customer}`
        : `row:${index}`;
    distinctVisits.set(key, row);
  });
  const visitCountByRegion = new Map<string, number>();
  for (const row of distinctVisits.values()) {
    const region = read(row, "region") || "Não Informada";
    visitCountByRegion.set(region, (visitCountByRegion.get(region) ?? 0) + 1);
  }
  const visitTargetByRegion = new Map<string, number>();
  for (const row of scopedTargets) {
    const target = numberValue(row, "visitTarget");
    if (target === null) continue;
    const seller = read(row, "seller");
    const region = read(row, "region") || officialRegionBySeller.get(normalizeKey(seller)) || "Não Informada";
    visitTargetByRegion.set(region, (visitTargetByRegion.get(region) ?? 0) + target);
  }
  const visitRegions = new Set([...visitCountByRegion.keys(), ...visitTargetByRegion.keys()]);

  const npsRows = engagementRows.filter(isNpsRow);
  const distinctNps = new Map<string, NormalizedRow>();
  npsRows.forEach((row, index) => {
    const evaluationId = read(row, "evaluationId");
    const date = parseDate(row.date);
    const customer = customerKey(row);
    const score = numberValue(row, "npsScore");
    const fallback = date && customer !== "name:"
      ? `fallback:${dateKey(date)}|${normalizeKey(read(row, "seller"))}|${customer}|${score}`
      : `row:${index}`;
    distinctNps.set(evaluationId ? `id:${normalizeKey(evaluationId)}` : fallback, row);
  });
  const npsValues = [...distinctNps.values()];
  const promoters = npsValues.filter((row) => (numberValue(row, "npsScore") ?? 0) >= 9).length;
  const detractors = npsValues.filter((row) => (numberValue(row, "npsScore") ?? 0) <= 6).length;
  const neutrals = npsValues.length - promoters - detractors;
  const npsScore = npsValues.length ? (promoters - detractors) / npsValues.length * 100 : null;
  const npsByRegion = new Map<string, NormalizedRow[]>();
  for (const row of npsValues) {
    const region = read(row, "region") || "Não Informada";
    const rows = npsByRegion.get(region) ?? [];
    rows.push(row);
    npsByRegion.set(region, rows);
  }
  const byRegion = [...npsByRegion.entries()].map(([region, rows]) => {
    const positive = rows.filter((row) => (numberValue(row, "npsScore") ?? 0) >= 9).length;
    const negative = rows.filter((row) => (numberValue(row, "npsScore") ?? 0) <= 6).length;
    return { region, score: (positive - negative) / rows.length * 100, total: rows.length };
  }).sort((a, b) => b.score - a.score);

  const visitRegionsSummary = [...visitRegions].map((region) => ({
    region,
    count: visitCountByRegion.get(region) ?? 0,
    target: visitTargetByRegion.get(region) ?? null,
  })).sort((a, b) => b.count - a.count);

  const monthDate = startOfMonth(month);
  const daysInMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
  const observedDays = currentSales.map((row) => parseDate(row.date)?.getDate() ?? 0);
  const observedMaxDay = Math.max(0, ...observedDays);
  const selectedDay = latestDataMonth === month
    ? Math.max(1, Math.min(daysInMonth, observedMaxDay))
    : daysInMonth;
  const dailyMap = new Map<number, number>();
  currentSales.forEach((row) => {
    const date = parseDate(row.date);
    if (!date) return;
    const day = date.getDate();
    dailyMap.set(day, (dailyMap.get(day) ?? 0) + (numberValue(row, "revenue") ?? 0));
  });
  let running = 0;
  const daily = Array.from({ length: selectedDay }, (_, index) => {
    const day = index + 1;
    running += dailyMap.get(day) ?? 0;
    return {
      day: String(day).padStart(2, "0"),
      revenue: dailyMap.get(day) ?? 0,
      cumulative: running,
      target: targetRevenue !== null ? targetRevenue / daysInMonth * day : null,
    };
  });

  const salesHistory = aggregateSalesByMonth(salesRows);
  const marginHistory = aggregateMarginByMonth(marginDatasetRows);
  const monthly: MonthlyPoint[] = Array.from({ length: 12 }, (_, index) => shiftMonth(month, index - 11)).map((currentMonth) => {
    const current = salesHistory.get(currentMonth);
    const previous = salesHistory.get(shiftMonth(currentMonth, -12));
    const currentMargin = marginHistory.get(currentMonth);
    const previousMargin = marginHistory.get(shiftMonth(currentMonth, -12));
    return {
      month: currentMonth,
      label: formatMonth(currentMonth),
      revenue: current?.revenue ?? null,
      previousRevenue: previous?.revenue ?? null,
      weight: current ? current.weight / 1000 : null,
      previousWeight: previous ? previous.weight / 1000 : null,
      contributionPct: currentMargin?.contributionPct ?? null,
      previousContributionPct: previousMargin?.contributionPct ?? null,
      margin2Pct: currentMargin?.margin2Pct ?? null,
      previousMargin2Pct: previousMargin?.margin2Pct ?? null,
    };
  });

  const reactivatedBySeller = new Map<string, { count: number; revenue: number }>();
  const reactivatedByBand = new Map<string, number>(INACTIVITY_BANDS.map((band) => [band, 0]));
  const currentSalesByClient = new Map<string, { revenue: number; sellerRevenue: Map<string, number> }>();
  for (const row of currentSales) {
    const key = customerKey(row);
    if (key === "name:") continue;
    const client = currentSalesByClient.get(key) ?? { revenue: 0, sellerRevenue: new Map<string, number>() };
    const rowRevenue = numberValue(row, "revenue") ?? 0;
    client.revenue += rowRevenue;
    const seller = read(row, "seller") || "Sem vendedor";
    client.sellerRevenue.set(seller, (client.sellerRevenue.get(seller) ?? 0) + rowRevenue);
    currentSalesByClient.set(key, client);
  }
  let recoveredRevenue = 0;
  let reactivatedCount = 0;
  for (const [key, sale] of currentSalesByClient) {
    const client = inactiveByCustomer.get(key);
    if (!client || client.days === null || client.days < 60) continue;
    reactivatedCount += 1;
    recoveredRevenue += sale.revenue;
    reactivatedByBand.set(client.band, (reactivatedByBand.get(client.band) ?? 0) + 1);
    const seller = [...sale.sellerRevenue.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Sem vendedor";
    const totals = reactivatedBySeller.get(seller) ?? { count: 0, revenue: 0 };
    totals.count += 1;
    totals.revenue += sale.revenue;
    reactivatedBySeller.set(seller, totals);
  }
  const hasReactivationSources = Boolean(datasets.sales && datasets.inactive);

  const importedAt = Object.values(datasets).map((dataset) => dataset?.importedAt).filter((value): value is string => Boolean(value)).sort().at(-1) ?? null;
  const missing: string[] = [];
  if (!salesDataset) missing.push("pedidos/faturamento");
  if (!datasets.targets) missing.push("metas complementares");
  if (!datasets.sellerTargets) missing.push("metas oficiais de peso");
  if (!datasets.engagement) missing.push("visitas e NPS");
  if (!datasets.quotes) missing.push("cotações");
  if (!datasets.inactive) missing.push("clientes inativos");
  if (!datasets.margin) missing.push("margem de contribuição");

  return {
    month,
    latestDataMonth,
    importedAt,
    hasSales: Boolean(salesDataset && currentSales.length),
    revenue,
    weight,
    ticketAverage,
    pricePerKg,
    targetRevenue,
    targetWeight: hasOfficialWeightTargets ? officialWeightTargetTotal : targets.weightTarget,
    contributionPct: margin.contributionPct,
    margin2Pct: margin.margin2Pct,
    months: monthKeys,
    positivityPct,
    positiveCustomers,
    activePortfolio: targets.activePortfolio,
    orderCount,
    channelTotals,
    quotes,
    visits: {
      count: datasets.engagement ? distinctVisits.size : null,
      target: targets.visitTarget,
      byRegion: visitRegionsSummary,
    },
    nps: { score: npsScore, total: npsValues.length, promoters, neutrals, detractors, byRegion },
    rankings,
    daily,
    monthly,
    inactivity,
    inactiveClients,
    inactiveSummary,
    reactivated: {
      count: hasReactivationSources ? reactivatedCount : null,
      recoveredRevenue: hasReactivationSources ? recoveredRevenue : null,
      ticketAverage: hasReactivationSources && reactivatedCount ? recoveredRevenue / reactivatedCount : null,
      ratePct: hasReactivationSources && inactiveSummary.inactiveCount
        ? reactivatedCount / inactiveSummary.inactiveCount * 100
        : null,
      byBand: INACTIVITY_BANDS.map((band) => ({ band, count: reactivatedByBand.get(band) ?? 0 })),
      bySeller: [...reactivatedBySeller.entries()].map(([seller, value]) => ({ seller, ...value })).sort((a, b) => b.count - a.count),
    },
    missing,
  };
}
