import { describe, expect, it } from "vitest";
import { calculateDashboard, parseDate, toNumber } from "./analytics";
import type { ImportedDataset, NormalizedRow } from "./types";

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

  it("classifies inactive bands and returns no potential when the field is absent", () => {
    const model = calculateDashboard({
      inactive: dataset("inactive", [
        { customerId: "C1", customer: "Cliente A", inactiveDays: 75, seller: "Ana" },
        { customerId: "C2", customer: "Cliente B", inactiveDays: 181, seller: "Beto" },
      ]),
    }, "2026-12");

    expect(model.inactivity.find((item) => item.band === "60–90 dias")?.count).toBe(1);
    expect(model.inactivity.find((item) => item.band === "Acima de 180 dias")?.count).toBe(1);
    expect(model.inactiveClients.every((client) => client.potential === null)).toBe(true);
  });
});
