import { describe, expect, it } from "vitest";
import { calculateDashboard, parseDate, toNumber } from "./analytics";
import { suggestMappings, type ImportedDataset, type NormalizedRow } from "./types";

function dataset(kind: "sales" | "quotes" | "inactive" | "targets" | "engagement", rows: NormalizedRow[]): ImportedDataset {
  return {
    kind,
    fileName: `${kind}.xlsx`,
    importedAt: "2026-12-09T12:00:00.000Z",
    rowCount: rows.length,
    mappings: {},
    rows,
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
  it("uses weighted margin ratios instead of averaging percentages", () => {
    const model = calculateDashboard({
      sales: dataset("sales", [
        { date: "2026-12-01", revenue: 100, contributionRs: 30, margin2Rs: 20 },
        { date: "2026-12-02", revenue: 900, contributionRs: 90, margin2Rs: 45 },
      ]),
    }, "2026-12");

    expect(model.contributionPct).toBe(12);
    expect(model.margin2Pct).toBe(6.5);
  });

  it("sums item lines but counts each order once", () => {
    const model = calculateDashboard({
      sales: dataset("sales", [
        { date: "2026-12-01", orderId: "P1", invoiceId: "NF1", revenue: 100, weight: 20 },
        { date: "2026-12-01", orderId: "P1", invoiceId: "NF1", revenue: 200, weight: 30 },
      ]),
    }, "2026-12");

    expect(model.revenue).toBe(300);
    expect(model.weight).toBe(50);
    expect(model.orderCount).toBe(1);
  });

  it("converts a quote only when a negotiation has a closed outcome", () => {
    const model = calculateDashboard({
      quotes: dataset("quotes", [
        { date: "2026-12-01", quoteId: "Q1", negotiationId: "N1", status: "Em aberto", value: 100 },
        { date: "2026-12-02", quoteId: "Q2", negotiationId: "N1", status: "Faturado", value: 100, orderRef: "P1" },
        { date: "2026-12-03", quoteId: "Q3", negotiationId: "N2", status: "Em aberto", value: 50 },
      ]),
    }, "2026-12");

    expect(model.quotes.count).toBe(3);
    expect(model.quotes.converted).toBe(1);
    expect(model.quotes.openCount).toBe(1);
    expect(model.quotes.openValue).toBe(50);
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
    expect(model.visits.byRegion).toEqual([{ region: "Norte", count: 2 }]);
    expect(model.nps.total).toBe(1);
  });

  it("counts each inactive customer once and avoids summing duplicate potential", () => {
    const model = calculateDashboard({
      inactive: dataset("inactive", [
        { customerId: "C1", customer: "Cliente A", inactiveDays: 75, potential: 1000, seller: "Ana" },
        { customerId: "C1", customer: "Cliente A", inactiveDays: 68, potential: 900, seller: "Ana" },
        { customerId: "C2", customer: "Cliente B", inactiveDays: 181, seller: "Beto" },
      ]),
    }, "2026-12");

    expect(model.inactivity.find((item) => item.band === "60–90 dias")?.count).toBe(1);
    expect(model.inactivity.find((item) => item.band === "60–90 dias")?.potential).toBe(900);
    expect(model.inactivity.find((item) => item.band === "Acima de 180 dias")?.count).toBe(1);
    expect(model.inactiveClients).toHaveLength(2);
  });
});
