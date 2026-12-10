import { describe, expect, it } from "vitest";
import { parseSellerMarginReport, parseSellerTargetReport } from "./reportParsers";

describe("official seller report parsers", () => {
  it("extracts parallel channel goals, global targets, filled-down regions, and zero seller goals", () => {
    const rows: unknown[][] = [
      ["Atacado", null, null, null, "Varejo", null, null],
      [null, null, "Data Base: dez-26", null, null, null, null],
      [],
      ["Região", "Vendedor", "Meta em kg", null, "Região", "Vendedor", "Meta em kg"],
      [null, null, "2.232.000", null, null, null, "1.176.000"],
      ["SP", "ATF - Vendedor A", 0, null, "Rota 1", "VARE - Vendedor B", "100.500"],
      [null, "ATR - Representante", "-", null, null, "VCORP - Vendedor C", 200],
      [null, "Total Atacado", 1785600, null, null, "Subtotal Varejo", 1179367],
    ];

    const result = parseSellerTargetReport(rows, "Metas.xlsx");
    const globals = result.filter((row) => row.globalWeightTarget !== undefined);
    const sellers = result.filter((row) => row.seller !== undefined);

    expect(globals).toEqual([
      { month: "2026-12", channel: "Atacado", globalWeightTarget: 2232000 },
      { month: "2026-12", channel: "Varejo", globalWeightTarget: 1176000 },
    ]);
    expect(sellers).toEqual([
      { month: "2026-12", channel: "Atacado", seller: "ATF - Vendedor A", region: "SP", weightTarget: 0 },
      { month: "2026-12", channel: "Representantes", seller: "ATR - Representante", region: "SP", weightTarget: 0 },
      { month: "2026-12", channel: "Varejo", seller: "VARE - Vendedor B", region: "Rota 1", weightTarget: 100500 },
      { month: "2026-12", channel: "Varejo", seller: "VCORP - Vendedor C", region: "Rota 1", weightTarget: 200 },
    ]);
  });

  it("fills down seller margin dimensions, normalizes fractions, and drops total rows", () => {
    const rows: unknown[][] = [
      ["MargemResumo"],
      [],
      [null, null, null, null, "Receita líquida", null, "MCII Reposição (%/RL)", null, "MCII Estoque (%/RL)"],
      ["Mercado", "Região", "Vendedor", "Grupo", "Real", null, "Real", null, "Real"],
      ["Atacado", "SP", "ATF - Vendedor A", "Grupo 1", 1000, null, 0.12, null, 0.08],
      [null, null, null, "Grupo 2", 3000, null, 0.2, null, 0.1],
      [null, null, "Total Atacado", "Total", 4000, null, 0.18, null, 0.095],
    ];

    const result = parseSellerMarginReport(rows, "MargemResumo_GABR_20261203_envio.xlsx");

    expect(result).toEqual([
      {
        month: "2026-12",
        channel: "Atacado",
        seller: "ATF - Vendedor A",
        region: "SP",
        netRevenue: 1000,
        contributionPct: 12,
        margin2Pct: 8,
      },
      {
        month: "2026-12",
        channel: "Atacado",
        seller: "ATF - Vendedor A",
        region: "SP",
        netRevenue: 3000,
        contributionPct: 20,
        margin2Pct: 10,
      },
    ]);
  });
});
