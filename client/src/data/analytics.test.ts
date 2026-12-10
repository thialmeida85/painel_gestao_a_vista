import { describe, expect, it } from "vitest";
import { calculateDashboard, classifyRankingGroup, parseDate, toNumber } from "./analytics";
import { suggestMappings, type DatasetKind, type ImportedDataset, type NormalizedRow } from "./types";

function dataset(kind: DatasetKind, rows: NormalizedRow[]): ImportedDataset {
  return {
    kind,
    fileName: `${kind}.xlsx`,
    importedAt: "2026-12-09T12:00:00.000Z",
    rowCount: rows.length,
    mappings: {},
    rows,
  };
}

function billedSale(overrides: NormalizedRow = {}): NormalizedRow {
  return {
    date: "2026-12-01",
    invoiceId: "NF1",
    orderId: "P1",
    itemId: "1",
    revenue: 100,
    weight: 20,
    seller: "ATF - Vendedor",
    customerId: "100",
    ...overrides,
  };
}

describe("analytics numeric and date normalization", () => {
  it("parses Brazilian and US decimal formats", () => {
    expect(toNumber("1.234,56")).toBe(1234.56);
    expect(toNumber("1,234.56")).toBe(1234.56);
    expect(toNumber("R$ 250,40")).toBe(250.4);
  });

  it("parses Brazilian and ISO dates", () => {
    expect(parseDate("09/12/2026")?.getFullYear()).toBe(2026);
    expect(parseDate("2026-12-09")?.getMonth()).toBe(11);
    const excelSerial = (Date.UTC(2026, 11, 1) - Date.UTC(1899, 11, 30)) / 86_400_000;
    expect(parseDate(excelSerial)?.getMonth()).toBe(11);
  });

  it("prefers invoice measures and never assumes the sketch key is a negotiation ID", () => {
    const sales = suggestMappings("sales", [
      "Data Documento Pedido",
      "Data Nota Fiscal",
      "Total",
      "Fat R$",
      "Peso",
      "Peso NF",
    ]);
    const quotes = suggestMappings("quotes", ["NumeroCotacao", "ChaveEsboco", "HoraAdicaoCotacao"]);

    expect(sales.date).toBe("Data Nota Fiscal");
    expect(sales.revenue).toBe("Fat R$");
    expect(sales.weight).toBe("Peso NF");
    expect(quotes.quoteId).toBe("NumeroCotacao");
    expect(quotes.quoteTime).toBe("HoraAdicaoCotacao");
    expect(quotes.negotiationId).toBe("");
  });
});

describe("dashboard business rules", () => {
  it("classifies seller rankings deterministically by seller prefix", () => {
    expect(classifyRankingGroup("VCORP - Vendedor", "Atacado")).toBe("retail");
    expect(classifyRankingGroup("ATF - Vendedor", "Varejo")).toBe("wholesale");
    expect(classifyRankingGroup("ATR - Vendedor", "Atacado")).toBe("representatives");
    expect(classifyRankingGroup("DIR - Eder", "Outros")).toBe("other");
    expect(classifyRankingGroup("Heraclito", "Atacado")).toBe("other");
    expect(classifyRankingGroup("Vendedor desconhecido", "Atacado")).toBe("other");
  });

  it("weights imported margin ratios by net revenue, rather than averaging percentages", () => {
    const model = calculateDashboard({
      sales: dataset("sales", [billedSale()]),
      margin: dataset("margin", [
        { month: "2026-12", seller: "ATF - A", netRevenue: 100, contributionPct: 30, margin2Pct: 20 },
        { month: "2026-12", seller: "ATF - B", netRevenue: 900, contributionPct: 10, margin2Pct: 5 },
      ]),
    }, "2026-12");

    expect(model.contributionPct).toBe(12);
    expect(model.margin2Pct).toBe(6.5);
  });

  it("filters unbilled and cancelled lines and deduplicates invoice items", () => {
    const duplicate = billedSale({ revenue: 100, weight: 20, itemId: "1" });
    const model = calculateDashboard({
      sales: dataset("sales", [
        duplicate,
        { ...duplicate },
        billedSale({ revenue: 200, weight: 30, itemId: "2" }),
        billedSale({ invoiceId: "", revenue: 900, itemId: "3" }),
        billedSale({ status: "Cancelada", revenue: 500, itemId: "4" }),
      ]),
    }, "2026-12");

    expect(model.revenue).toBe(300);
    expect(model.weight).toBe(50);
    expect(model.orderCount).toBe(1);
  });

  it("uses the official global channel targets and seller weight targets", () => {
    const model = calculateDashboard({
      sales: dataset("sales", [
        billedSale({ seller: "ATF - A", revenue: 100, weight: 70 }),
        billedSale({ seller: "ATR - B", orderId: "P2", invoiceId: "NF2", revenue: 100, weight: 30 }),
        billedSale({ seller: "VARE - C", orderId: "P3", invoiceId: "NF3", revenue: 100, weight: 25 }),
      ]),
      sellerTargets: dataset("sellerTargets", [
        { month: "2026-12", channel: "Atacado", globalWeightTarget: 200 },
        { month: "2026-12", channel: "Varejo", globalWeightTarget: 100 },
        { month: "2026-12", channel: "Atacado", seller: "ATF - A", region: "SP", weightTarget: 0 },
        { month: "2026-12", channel: "Representantes", seller: "ATR - B", region: "MG", weightTarget: 50 },
        { month: "2026-12", channel: "Varejo", seller: "VARE - C", region: "SUL", weightTarget: 20 },
      ]),
    }, "2026-12");

    expect(model.targetWeight).toBe(300);
    expect(model.channelTotals.find((item) => item.channel === "Atacado")?.targetWeight).toBe(200);
    expect(model.rankings.find((item) => item.seller === "ATF - A")?.targetWeight).toBe(0);
    expect(model.rankings.find((item) => item.seller === "ATR - B")?.region).toBe("MG");
    expect(model.rankings.find((item) => item.seller === "ATR - B")?.channel).toBe("Representantes");
  });

  it("converts customer intent once while reporting quote-header counts and open values", () => {
    const model = calculateDashboard({
      quotes: dataset("quotes", [
        { date: "2026-12-01", quoteId: "Q1", negotiationId: "N1", status: "Em aberto", value: 100 },
        { date: "2026-12-02", quoteId: "Q2", negotiationId: "N1", status: "Faturado", value: 100, orderRef: "P1" },
        { date: "2026-12-03", quoteId: "Q3", negotiationId: "N2", status: "Em aberto", value: 50 },
      ]),
    }, "2026-12");

    expect(model.quotes.count).toBe(3);
    expect(model.quotes.converted).toBe(1);
    expect(model.quotes.openCount).toBe(2);
    expect(model.quotes.openValue).toBe(150);
    expect(model.quotes.conversionPct).toBe(50);
  });

  it("groups quote item rows with a missing quote number by customer, date and time", () => {
    const model = calculateDashboard({
      quotes: dataset("quotes", [
        { date: "2026-12-01", quoteId: null, quoteTime: "10:30", customerId: "C1", status: "Em aberto", value: 100 },
        { date: "2026-12-01", quoteId: "", quoteTime: "10:30", customerId: "C1", status: "Em aberto", value: 200 },
        { date: "2026-12-01", quoteId: null, quoteTime: "11:00", customerId: "C1", status: "Em aberto", value: 50 },
      ]),
    }, "2026-12");

    expect(model.quotes.count).toBe(2);
  });

  it("calculates NPS from distinct evaluations", () => {
    const model = calculateDashboard({
      engagement: dataset("engagement", [
        { date: "2026-12-01", eventType: "NPS", evaluationId: "E1", npsScore: 10 },
        { date: "2026-12-02", eventType: "NPS", evaluationId: "E1", npsScore: 10 },
        { date: "2026-12-03", eventType: "NPS", evaluationId: "E2", npsScore: 8 },
        { date: "2026-12-04", eventType: "NPS", evaluationId: "E3", npsScore: 5 },
      ]),
    }, "2026-12");

    expect(model.nps.total).toBe(3);
    expect(model.nps.promoters).toBe(1);
    expect(model.nps.neutrals).toBe(1);
    expect(model.nps.detractors).toBe(1);
    expect(model.nps.score).toBe(0);
  });

  it("deduplicates visits and NPS rows without event IDs using their business keys", () => {
    const model = calculateDashboard({
      engagement: dataset("engagement", [
        { date: "2026-12-01", eventType: "Visita", visitId: "V1", customerId: "C1", seller: "Ana", region: "Norte" },
        { date: "2026-12-01", eventType: "Visita", visitId: "V1", customerId: "C1", seller: "Ana", region: "Norte" },
        { date: "2026-12-02", eventType: "Visita", customerId: "C2", seller: "Ana", region: "Norte" },
        { date: "2026-12-02", eventType: "Visita", customerId: "C2", seller: "Ana", region: "Norte" },
        { date: "2026-12-03", eventType: "NPS", customerId: "C3", seller: "Ana", npsScore: 9 },
        { date: "2026-12-03", eventType: "NPS", customerId: "C3", seller: "Ana", npsScore: 9 },
      ]),
    }, "2026-12");

    expect(model.visits.count).toBe(2);
    expect(model.visits.byRegion).toEqual([{ region: "Norte", count: 2, target: null }]);
    expect(model.nps.total).toBe(1);
  });

  it("counts unique inactive clients and keeps sem-venda and credit details separate", () => {
    const model = calculateDashboard({
      inactive: dataset("inactive", [
        { customerId: "001.0", customer: "Cliente A", inactiveDays: 75, creditLimit: 1000, seller: "Ana" },
        { customerId: "001", customer: "Cliente A", inactiveDays: 68, creditLimit: 900, seller: "Ana" },
        { customerId: "2", customer: "Cliente B", inactiveDays: 181, creditLimit: 500, seller: "Beto" },
        { customerId: "3", customer: "Cliente C", inactiveDays: null, inactiveBand: "Sem Venda" },
      ]),
    }, "2026-12");

    expect(model.inactivity.find((item) => item.band === "60–90 dias")?.count).toBe(1);
    expect(model.inactivity.find((item) => item.band === "60–90 dias")?.creditLimit).toBe(900);
    expect(model.inactivity.find((item) => item.band === "Acima de 180 dias")?.count).toBe(1);
    expect(model.inactiveSummary.noPurchaseCount).toBe(1);
    expect(model.inactiveClients).toHaveLength(3);
  });

  it("reactivates a base customer with at least 60 inactive days and counts current revenue once", () => {
    const model = calculateDashboard({
      sales: dataset("sales", [
        billedSale({ date: "2026-12-02", customerId: "123", revenue: 300, itemId: "1" }),
        billedSale({ date: "2026-12-02", customerId: "123", revenue: 200, itemId: "2" }),
        billedSale({ date: "2026-12-03", orderId: "P2", invoiceId: "NF2", customerId: "999", revenue: 500 }),
      ]),
      inactive: dataset("inactive", [
        { customerId: "000123.0", customer: "Cliente reativado", inactiveDays: 90, creditLimit: 100 },
      ]),
    }, "2026-12");

    expect(model.reactivated.count).toBe(1);
    expect(model.reactivated.recoveredRevenue).toBe(500);
    expect(model.reactivated.ticketAverage).toBe(500);
    expect(model.reactivated.ratePct).toBe(100);
    expect(model.reactivated.byBand[0].count).toBe(1);
  });
});
