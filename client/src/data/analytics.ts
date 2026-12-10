import type { DatasetKind, ImportedDataset, NormalizedRow } from "@/data/types";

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
  marginPct: number | null;
}

export interface InactiveClient {
  id: string;
  name: string;
  seller: string;
  region: string;
  days: number | null;
  band: string;
  potential: number | null;
}

export interface DashboardModel {
  month: string;
  latestDataMonth: string | null;
  importedAt: string | null;
  hasSales: boolean;
  revenue: number | null;
  weight: number | null;
  targetRevenue: number | null;
  targetWeight: number | null;
  contributionPct: number | null;
  margin2Pct: number | null;
  positivityPct: number | null;
  positiveCustomers: number;
  activePortfolio: number | null;
  orderCount: number;
  channelTotals: Array<{ channel: string; revenue: number; weight: number; targetRevenue: number | null; targetWeight: number | null }>;
  quotes: { count: number | null; converted: number | null; openCount: number | null; openValue: number | null; conversionPct: number | null; basis: string; hasQuotes: boolean };
  visits: { count: number | null; target: number | null; byRegion: Array<{ region: string; count: number }> };
  nps: { score: number | null; total: number; promoters: number; neutrals: number; detractors: number; byRegion: Array<{ region: string; score: number; total: number }> };
  rankings: RankingRow[];
  daily: Array<{ day: string; revenue: number; cumulative: number; target: number | null }>;
  monthly: MonthlyPoint[];
  inactivity: Array<{ band: string; count: number; potential: number | null }>;
  inactiveClients: InactiveClient[];
  reactivated: { count: number | null; recoveredRevenue: number | null; bySeller: Array<{ seller: string; count: number; revenue: number }> };
  missing: string[];
}

const SALES_KIND: DatasetKind = "sales";
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const INACTIVITY_BANDS = ["60–90 dias", "91–120 dias", "121–180 dias", "Acima de 180 dias"];

function read(row: NormalizedRow | undefined, field: string) {
  const value = row?.[field];
  return value === null || value === undefined ? "" : String(value).trim();
}

export function toNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  let normalized = value.trim().replace(/\s/g, "").replace(/[^\d,.-]/g, "");
  if (!normalized) return null;
  const comma = normalized.lastIndexOf(",");
  const dot = normalized.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    normalized = comma > dot ? normalized.replace(/\./g, "").replace(",", ".") : normalized.replace(/,/g, "");
  } else if (comma >= 0) {
    normalized = normalized.replace(",", ".");
  }
  const number = Number(normalized);
  return Number.isFinite(number) ? number : null;
}

export function parseDate(value: unknown): Date | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value;
  if (typeof value === "number" && Number.isFinite(value)) {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const date = new Date(excelEpoch.getTime() + value * 86_400_000);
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

function normalizeText(value: unknown) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function datasetRows(datasets: Partial<Record<DatasetKind, ImportedDataset>>, kind: DatasetKind) {
  return datasets[kind]?.rows ?? [];
}

function sumField(rows: NormalizedRow[], field: string) {
  if (!rows.some((row) => row[field] !== null && row[field] !== undefined && row[field] !== "")) return null;
  return rows.reduce((sum, row) => sum + (toNumber(row[field]) ?? 0), 0);
}

function numberValue(row: NormalizedRow, field: string) {
  return toNumber(row[field]);
}

function daysFromInactiveRow(row: NormalizedRow) {
  const numeric = numberValue(row, "inactiveDays");
  if (numeric !== null) return Math.max(0, numeric);
  const label = normalizeText(read(row, "inactiveBand"));
  if (label.includes("60a90")) return 75;
  if (label.includes("91a120")) return 105;
  if (label.includes("121a180")) return 150;
  if (label.includes("acima180") || label.includes("mais180") || label.includes("180diasacima")) return 181;
  return null;
}

function classifyInactivity(days: number | null, label = "") {
  if (days === null) return normalizeText(label).includes("semvenda") ? "Sem venda" : "Sem faixa";
  if (days < 60) return "Até 59 dias";
  if (days <= 90) return INACTIVITY_BANDS[0];
  if (days <= 120) return INACTIVITY_BANDS[1];
  if (days <= 180) return INACTIVITY_BANDS[2];
  return INACTIVITY_BANDS[3];
}

function successfulStatus(status: string) {
  const value = normalizeText(status);
  return value.includes("faturad") || value === "pedido" || value.includes("atendida");
}

function openStatus(status: string) {
  const value = normalizeText(status);
  return value.includes("aberto") || value.includes("pendente") || value.includes("andamento");
}

function buildTargets(rows: NormalizedRow[], month: string) {
  const scoped = rows.filter((row) => monthFromValue(row.month) === month);
  const revenueTarget = sumField(scoped, "revenueTarget");
  const weightTarget = sumField(scoped, "weightTarget");
  const visitTarget = sumField(scoped, "visitTarget");
  const activePortfolio = sumField(scoped, "activePortfolio");
  const positivityTarget = sumField(scoped, "positivityTarget");
  return { scoped, revenueTarget, weightTarget, visitTarget, activePortfolio, positivityTarget };
}

function aggregateSalesByMonth(rows: NormalizedRow[]) {
  const aggregate = new Map<string, { revenue: number; weight: number; contribution: number; margin2: number; hasContribution: boolean; hasMargin2: boolean }>();
  for (const row of rows) {
    const date = parseDate(row.date);
    if (!date) continue;
    const key = monthKey(date);
    const current = aggregate.get(key) ?? { revenue: 0, weight: 0, contribution: 0, margin2: 0, hasContribution: false, hasMargin2: false };
    current.revenue += numberValue(row, "revenue") ?? 0;
    current.weight += numberValue(row, "weight") ?? 0;
    const contribution = numberValue(row, "contributionRs");
    const margin2 = numberValue(row, "margin2Rs");
    if (contribution !== null) { current.contribution += contribution; current.hasContribution = true; }
    if (margin2 !== null) { current.margin2 += margin2; current.hasMargin2 = true; }
    aggregate.set(key, current);
  }
  return aggregate;
}

export function calculateDashboard(
  datasets: Partial<Record<DatasetKind, ImportedDataset>>,
  requestedMonth?: string,
): DashboardModel {
  const salesDataset = datasets.sales;
  const salesRows = datasetRows(datasets, SALES_KIND);
  const monthKeys = [...new Set(salesRows.map((row) => {
    const date = parseDate(row.date);
    return date ? monthKey(date) : null;
  }).filter((value): value is string => Boolean(value)))].sort();
  const latestDataMonth = monthKeys.at(-1) ?? null;
  const month = requestedMonth && monthKeys.includes(requestedMonth)
    ? requestedMonth
    : latestDataMonth ?? monthKey(new Date());
  const currentSales = salesRows.filter((row) => {
    const date = parseDate(row.date);
    return date !== null && monthKey(date) === month;
  });
  const targetRows = datasetRows(datasets, "targets");
  const targets = buildTargets(targetRows, month);
  const revenue = sumField(currentSales, "revenue");
  const weight = sumField(currentSales, "weight");
  const contribution = sumField(currentSales, "contributionRs");
  const margin2 = sumField(currentSales, "margin2Rs");
  const contributionPct = contribution !== null && revenue !== null && revenue !== 0 ? contribution / revenue * 100 : null;
  const margin2Pct = margin2 !== null && revenue !== null && revenue !== 0 ? margin2 / revenue * 100 : null;
  const positiveCustomers = new Set(currentSales.filter((row) => normalizeText(read(row, "status")).includes("faturad") || Boolean(read(row, "invoiceId"))).map((row) => read(row, "customerId") || normalizeText(read(row, "customer"))).filter(Boolean)).size;
  const positivityPct = targets.activePortfolio && targets.activePortfolio > 0 ? positiveCustomers / targets.activePortfolio * 100 : null;
  const orderCount = new Set(currentSales.map((row) => {
    const orderId = read(row, "orderId");
    const invoiceId = read(row, "invoiceId");
    return orderId ? `pedido:${orderId}` : invoiceId ? `nf:${invoiceId}` : "";
  }).filter(Boolean)).size;

  const channelMap = new Map<string, { revenue: number; weight: number }>();
  const sellerMap = new Map<string, RankingRow & { contribution: number; hasContribution: boolean }>();
  for (const row of currentSales) {
    const channel = read(row, "channel") || "Não classificado";
    const channelKey = normalizeText(channel);
    const channelTotal = channelMap.get(channelKey) ?? { revenue: 0, weight: 0 };
    channelTotal.revenue += numberValue(row, "revenue") ?? 0;
    channelTotal.weight += numberValue(row, "weight") ?? 0;
    channelMap.set(channelKey, channelTotal);

    const seller = read(row, "seller") || "Sem vendedor";
    const region = read(row, "region") || "Sem região";
    const sellerKey = `${normalizeText(seller)}|${normalizeText(region)}|${channelKey}`;
    const rank = sellerMap.get(sellerKey) ?? { seller, region, channel, revenue: 0, weight: 0, targetRevenue: null, marginPct: null, contribution: 0, hasContribution: false };
    rank.revenue += numberValue(row, "revenue") ?? 0;
    rank.weight += numberValue(row, "weight") ?? 0;
    const contribution = numberValue(row, "contributionRs");
    if (contribution !== null) { rank.contribution += contribution; rank.hasContribution = true; }
    sellerMap.set(sellerKey, rank);
  }

  const channelTotals = [...channelMap.entries()].map(([channelKey, totals]) => {
    const label = currentSales.find((row) => normalizeText(read(row, "channel")) === channelKey);
    const channel = label ? read(label, "channel") : "Não classificado";
    const targetRowsForChannel = targets.scoped.filter((row) => !read(row, "channel") || normalizeText(read(row, "channel")) === channelKey);
    return {
      channel,
      revenue: totals.revenue,
      weight: totals.weight,
      targetRevenue: sumField(targetRowsForChannel, "revenueTarget"),
      targetWeight: sumField(targetRowsForChannel, "weightTarget"),
    };
  }).sort((a, b) => b.revenue - a.revenue);

  const rankings = [...sellerMap.values()].map((row) => ({
    ...row,
    targetRevenue: (() => {
      const scoped = targets.scoped.filter((target) => {
        const seller = read(target, "seller"); const region = read(target, "region"); const channel = read(target, "channel");
        return (!seller || normalizeText(seller) === normalizeText(row.seller)) && (!region || normalizeText(region) === normalizeText(row.region)) && (!channel || normalizeText(channel) === normalizeText(row.channel)) && Boolean(seller || region || channel);
      });
      return sumField(scoped, "revenueTarget");
    })(),
    marginPct: row.hasContribution && row.revenue ? row.contribution / row.revenue * 100 : null,
  })).sort((a, b) => b.revenue - a.revenue);

  const quoteRows = datasetRows(datasets, "quotes").filter((row) => {
    const date = parseDate(row.date);
    return date !== null && monthKey(date) === month;
  });
  const quoteGroups = new Map<string, { quoteId: string; negotiationId: string; customerKey: string; quoteDate: string; openValue: number; converted: boolean }>();
  for (const [index, row] of quoteRows.entries()) {
    const date = parseDate(row.date);
    const customerKey = read(row, "customerId") || normalizeText(read(row, "customer"));
    const quoteDateKey = date ? dateKey(date) : "";
    const fallbackQuoteId = customerKey && quoteDateKey
      ? `sem-id:${customerKey}|${quoteDateKey}|${read(row, "quoteTime")}`
      : `linha-${index}`;
    const quoteId = read(row, "quoteId") || fallbackQuoteId;
    let group = quoteGroups.get(quoteId);
    if (!group) {
      group = { quoteId, negotiationId: read(row, "negotiationId"), customerKey, quoteDate: String(row.date ?? ""), openValue: 0, converted: false };
      quoteGroups.set(quoteId, group);
    }
    const status = read(row, "status");
    const lineValue = numberValue(row, "value") ?? 0;
    if (openStatus(status)) group.openValue += lineValue;
    if (successfulStatus(status) || Boolean(read(row, "orderRef"))) group.converted = true;
  }
  const quotes = [...quoteGroups.values()];
  const hasNegotiationKey = quotes.some((quote) => Boolean(quote.negotiationId));
  const negotiations = new Map<string, { converted: boolean; openValue: number }>();
  for (const quote of quotes) {
    const quoteDate = parseDate(quote.quoteDate);
    const weekStart = quoteDate ? new Date(quoteDate.getFullYear(), quoteDate.getMonth(), quoteDate.getDate() - ((quoteDate.getDay() + 6) % 7)) : null;
    const fallbackKey = quote.customerKey && weekStart ? `cliente-${quote.customerKey}|semana-${monthKey(weekStart)}-${weekStart.getDate()}` : quote.quoteId;
    const key = hasNegotiationKey && quote.negotiationId ? quote.negotiationId : fallbackKey;
    const existing = negotiations.get(key) ?? { converted: false, openValue: 0 };
    existing.converted = existing.converted || quote.converted;
    existing.openValue += quote.openValue;
    negotiations.set(key, existing);
  }
  const eligibleNegotiations = [...negotiations.values()].filter((quote) => quote.converted || quote.openValue > 0);
  const convertedCount = eligibleNegotiations.filter((quote) => quote.converted).length;
  const quoteOpenGroups = [...negotiations.values()].filter((quote) => !quote.converted && quote.openValue > 0);
  const quotesSummary = {
    count: datasets.quotes ? quotes.length : null,
    converted: datasets.quotes ? convertedCount : null,
    openCount: datasets.quotes ? quoteOpenGroups.length : null,
    openValue: datasets.quotes ? quoteOpenGroups.reduce((sum, quote) => sum + quote.openValue, 0) : null,
    conversionPct: eligibleNegotiations.length ? convertedCount / eligibleNegotiations.length * 100 : null,
    basis: hasNegotiationKey ? "por negociação" : "por cliente/semana (ou cotação)",
    hasQuotes: Boolean(datasets.quotes),
  };

  const inactiveRows = datasetRows(datasets, "inactive");
  const clientById = new Map<string, InactiveClient>();
  inactiveRows.forEach((row, index) => {
    const days = daysFromInactiveRow(row);
    const customerId = read(row, "customerId");
    const customerName = read(row, "customer");
    const id = customerId || normalizeText(customerName) || `cliente-${index}`;
    const key = customerId ? `id:${customerId}` : customerName ? `nome:${normalizeText(customerName)}` : `linha:${index}`;
    const candidate: InactiveClient = {
      id,
      name: customerName || customerId || "Cliente sem nome",
      seller: read(row, "seller") || "Sem vendedor",
      region: read(row, "region") || "Sem região",
      days,
      band: classifyInactivity(days, read(row, "inactiveBand")),
      potential: numberValue(row, "potential"),
    };
    const current = clientById.get(key);
    if (!current || (candidate.days !== null && (current.days === null || candidate.days < current.days))) {
      clientById.set(key, candidate);
    }
  });
  const clients = [...clientById.values()];
  const inactivity = [...INACTIVITY_BANDS, "Sem venda"].map((band) => {
    const bandClients = clients.filter((client) => client.band === band);
    const potentials = bandClients.map((client) => client.potential).filter((value): value is number => value !== null);
    return { band, count: bandClients.length, potential: potentials.length ? potentials.reduce((sum, value) => sum + value, 0) : null };
  });

  const engagementRows = datasetRows(datasets, "engagement").filter((row) => {
    const date = parseDate(row.date);
    return date !== null && monthKey(date) === month;
  });
  const visits = engagementRows.filter((row) => {
    const type = normalizeText(read(row, "eventType"));
    return type.includes("visita") || Boolean(read(row, "visitId"));
  });
  const visitKey = (row: NormalizedRow, index: number) => {
    const visitId = read(row, "visitId");
    if (visitId) return `id:${visitId}`;
    const date = parseDate(row.date);
    const customer = read(row, "customerId") || normalizeText(read(row, "customer"));
    if (!date || !customer) return `linha:${index}`;
    return `fallback:${dateKey(date)}|${normalizeText(read(row, "seller"))}|${customer}`;
  };
  const distinctVisits = new Map<string, NormalizedRow>();
  visits.forEach((row, index) => distinctVisits.set(visitKey(row, index), row));
  const visitByRegion = new Map<string, Set<string>>();
  [...distinctVisits.entries()].forEach(([key, row]) => {
    const region = read(row, "region") || "Sem região";
    if (!visitByRegion.has(region)) visitByRegion.set(region, new Set());
    visitByRegion.get(region)!.add(key);
  });
  const npsRows = engagementRows.filter((row) => {
    const score = numberValue(row, "npsScore");
    const type = normalizeText(read(row, "eventType"));
    return score !== null && score >= 0 && score <= 10 && (type.includes("nps") || Boolean(read(row, "evaluationId")) || !type);
  });
  const distinctNps = new Map<string, NormalizedRow>();
  npsRows.forEach((row, index) => {
    const evaluationId = read(row, "evaluationId");
    const date = parseDate(row.date);
    const customer = read(row, "customerId") || normalizeText(read(row, "customer"));
    const score = numberValue(row, "npsScore");
    const fallbackKey = date && customer
      ? `fallback:${dateKey(date)}|${normalizeText(read(row, "seller"))}|${customer}|${score}`
      : `linha:${index}`;
    distinctNps.set(evaluationId ? `id:${evaluationId}` : fallbackKey, row);
  });
  const promoters = [...distinctNps.values()].filter((row) => (numberValue(row, "npsScore") ?? 0) >= 9).length;
  const detractors = [...distinctNps.values()].filter((row) => (numberValue(row, "npsScore") ?? 0) <= 6).length;
  const neutrals = distinctNps.size - promoters - detractors;
  const npsScore = distinctNps.size ? (promoters - detractors) / distinctNps.size * 100 : null;
  const npsByRegion = new Map<string, NormalizedRow[]>();
  for (const row of distinctNps.values()) {
    const region = read(row, "region") || "Sem região";
    npsByRegion.set(region, [...(npsByRegion.get(region) ?? []), row]);
  }
  const byRegion = [...npsByRegion.entries()].map(([region, rows]) => {
    const high = rows.filter((row) => (numberValue(row, "npsScore") ?? 0) >= 9).length;
    const low = rows.filter((row) => (numberValue(row, "npsScore") ?? 0) <= 6).length;
    return { region, score: (high - low) / rows.length * 100, total: rows.length };
  }).sort((a, b) => b.score - a.score);

  const monthDate = startOfMonth(month);
  const daysInMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
  const selectedDay = latestDataMonth === month ? Math.min(new Date().getDate(), daysInMonth) : daysInMonth;
  const dailyMap = new Map<number, number>();
  currentSales.forEach((row) => {
    const date = parseDate(row.date);
    if (!date) return;
    const day = date.getDate();
    dailyMap.set(day, (dailyMap.get(day) ?? 0) + (numberValue(row, "revenue") ?? 0));
  });
  let running = 0;
  const daily = Array.from({ length: Math.max(1, selectedDay) }, (_, index) => {
    const day = index + 1;
    const dayRevenue = dailyMap.get(day) ?? 0;
    running += dayRevenue;
    return {
      day: String(day).padStart(2, "0"),
      revenue: dayRevenue,
      cumulative: running,
      target: targets.revenueTarget !== null ? targets.revenueTarget / daysInMonth * day : null,
    };
  });

  const monthAgg = aggregateSalesByMonth(salesRows);
  const monthly: MonthlyPoint[] = Array.from({ length: 12 }, (_, index) => shiftMonth(month, index - 11)).map((currentMonth) => {
    const current = monthAgg.get(currentMonth);
    const previous = monthAgg.get(shiftMonth(currentMonth, -12));
    return {
      month: currentMonth,
      label: formatMonth(currentMonth),
      revenue: current ? current.revenue : null,
      previousRevenue: previous ? previous.revenue : null,
      weight: current ? current.weight : null,
      previousWeight: previous ? previous.weight : null,
      contributionPct: current?.hasContribution && current.revenue ? current.contribution / current.revenue * 100 : null,
      previousContributionPct: previous?.hasContribution && previous.revenue ? previous.contribution / previous.revenue * 100 : null,
      margin2Pct: current?.hasMargin2 && current.revenue ? current.margin2 / current.revenue * 100 : null,
      previousMargin2Pct: previous?.hasMargin2 && previous.revenue ? previous.margin2 / previous.revenue * 100 : null,
    };
  });

  const salesHistoryByClient = new Map<string, Map<string, { date: Date; revenue: number }>>();
  for (const row of salesRows) {
    const customerKey = read(row, "customerId") || normalizeText(read(row, "customer"));
    const date = parseDate(row.date);
    if (!customerKey || !date) continue;
    const transactionKey = read(row, "invoiceId") || read(row, "orderId") || dateKey(date);
    const customerPurchases = salesHistoryByClient.get(customerKey) ?? new Map();
    const existing = customerPurchases.get(transactionKey) ?? { date, revenue: 0 };
    existing.revenue += numberValue(row, "revenue") ?? 0;
    if (date > existing.date) existing.date = date;
    customerPurchases.set(transactionKey, existing);
    salesHistoryByClient.set(customerKey, customerPurchases);
  }
  const reactivatedBySeller = new Map<string, { count: number; revenue: number }>();
  const reactivatedIds = new Set<string>();
  let recoveredRevenue = 0;
  let hasRecoveryRevenue = false;
  for (const [customerKey, purchaseMap] of salesHistoryByClient) {
    const purchases = [...purchaseMap.values()].sort((a, b) => b.date.getTime() - a.date.getTime());
    if (purchases.length < 2 || monthKey(purchases[0].date) !== month) continue;
    const daysBetween = Math.floor((purchases[0].date.getTime() - purchases[1].date.getTime()) / 86_400_000);
    if (daysBetween < 60) continue;
    reactivatedIds.add(customerKey);
    recoveredRevenue += purchases[0].revenue;
    hasRecoveryRevenue = true;
    const sourceRow = currentSales.find((row) => (read(row, "customerId") || normalizeText(read(row, "customer"))) === customerKey);
    const seller = sourceRow ? read(sourceRow, "seller") || "Sem vendedor" : "Sem vendedor";
    const aggregate = reactivatedBySeller.get(seller) ?? { count: 0, revenue: 0 };
    aggregate.count += 1;
    aggregate.revenue += purchases[0].revenue;
    reactivatedBySeller.set(seller, aggregate);
  }

  const importedAt = Object.values(datasets).map((dataset) => dataset?.importedAt).filter((value): value is string => Boolean(value)).sort().at(-1) ?? null;
  const missing: string[] = [];
  if (!salesDataset) missing.push("pedidos/faturamento");
  if (!datasets.targets) missing.push("metas");
  if (!datasets.engagement) missing.push("visitas e NPS");
  if (!datasets.quotes) missing.push("cotações");
  if (!datasets.inactive) missing.push("clientes inativos");
  if (!salesRows.some((row) => row.contributionRs !== null && row.contributionRs !== undefined)) missing.push("margem de contribuição");
  if (!salesRows.some((row) => row.margin2Rs !== null && row.margin2Rs !== undefined)) missing.push("margem II");

  return {
    month,
    latestDataMonth,
    importedAt,
    hasSales: Boolean(salesDataset),
    revenue,
    weight,
    targetRevenue: targets.revenueTarget,
    targetWeight: targets.weightTarget,
    contributionPct,
    margin2Pct,
    positivityPct,
    positiveCustomers,
    activePortfolio: targets.activePortfolio,
    orderCount,
    channelTotals,
    quotes: quotesSummary,
    visits: {
      count: datasets.engagement ? distinctVisits.size : null,
      target: targets.visitTarget,
      byRegion: [...visitByRegion.entries()].map(([region, ids]) => ({ region, count: ids.size })).sort((a, b) => b.count - a.count),
    },
    nps: { score: npsScore, total: distinctNps.size, promoters, neutrals, detractors, byRegion },
    rankings,
    daily,
    monthly,
    inactivity,
    inactiveClients: clients,
    reactivated: {
      count: salesDataset ? reactivatedIds.size : null,
      recoveredRevenue: salesDataset && hasRecoveryRevenue ? recoveredRevenue : null,
      bySeller: [...reactivatedBySeller.entries()].map(([seller, value]) => ({ seller, ...value })).sort((a, b) => b.count - a.count),
    },
    missing,
  };
}
