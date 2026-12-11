import { describe, expect, it } from "vitest";
import { buildCommercialSnapshot } from "./commercialSync";

describe("commercial spreadsheet sync", () => {
  it("aggregates real rows without inventing unavailable metrics", () => {
    const snapshot = buildCommercialSnapshot([
      {
        competencia: "2026-11",
        canal: "Varejo",
        tipo_vendedor: "Interno",
        vendedor: "VARC - Ana",
        regiao: "Sul",
        cidade: "Curitiba",
        volume_kg: "1.000",
        valor_brl: "5.000",
        margin1_brl: "",
        margin2_brl: "",
        meta_brl: "",
        populacao: "",
        consumo_aco_kg_capita: "",
      },
      {
        competencia: "2026-11",
        canal: "Atacado",
        tipo_vendedor: "Representante",
        vendedor: "ATR - Beto",
        regiao: "Sudeste",
        cidade: "Campinas",
        volume_kg: "2.000",
        valor_brl: "8.000",
        margin1_brl: "",
        margin2_brl: "",
        meta_brl: "",
        populacao: "",
        consumo_aco_kg_capita: "",
      },
    ]);

    expect(snapshot.summaries).toHaveLength(2);
    expect(snapshot.summaries[0]).toMatchObject({ channel: "Varejo", volume: 1, value: 5000, margin1: null, targetPercent: null });
    expect(snapshot.sellers.map((seller) => seller.name)).toEqual(["Beto", "Ana"]);
    expect(snapshot.monthly).toHaveLength(1);
    expect(snapshot.regions).toEqual([]);
  });
});
