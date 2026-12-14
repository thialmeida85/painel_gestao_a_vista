import { describe, expect, it } from "vitest";
import { buildCommercialSnapshot, mergeFactsIntoRows } from "./commercialSync";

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
    // Sem margem/meta na fonte: MCII e % metas ficam nulos (não inventar zero).
    const [beto, ana] = snapshot.sellers;
    expect(ana).toMatchObject({ ytdVolume: 1, ytdValue: 5000, mtdVolume: 1, mtdValue: 5000, margin2Percent: null, yearTargetPercent: null, monthTargetPercent: null });
    expect(beto.margin2Percent).toBeNull();
  });

  it("separa YTD/MTD, MCII e metas do ano/mês sem somar meta por linha", () => {
    const snapshot = buildCommercialSnapshot([
      { competencia: "2026-01", canal: "Atacado", tipo_vendedor: "Interno", vendedor: "ATF - Ana", regiao: "Sul", cidade: "Curitiba", volume_kg: "1.000", valor_brl: "4.000", margin2_brl: "400", meta_kg: "2.000" },
      { competencia: "2026-01", canal: "Atacado", tipo_vendedor: "Interno", vendedor: "ATF - Ana", regiao: "Sul", cidade: "Curitiba", volume_kg: "1.000", valor_brl: "4.000", margin2_brl: "400", meta_kg: "2.000" },
      { competencia: "2026-02", canal: "Atacado", tipo_vendedor: "Interno", vendedor: "ATF - Ana", regiao: "Sul", cidade: "Curitiba", volume_kg: "3.000", valor_brl: "15.000", margin2_brl: "3.000", meta_kg: "2.000" },
    ]);
    const [ana] = snapshot.sellers;
    // YTD (jan-fev): volume 5t, valor 23000, MCII = 3800/23000 = 16,52%
    expect(ana.ytdVolume).toBe(5);
    expect(ana.ytdValue).toBe(23000);
    expect(ana.margin2Percent).toBeCloseTo(16.5217, 3);
    // MTD (fev): volume 3t, valor 15000
    expect(ana.mtdVolume).toBe(3);
    expect(ana.mtdValue).toBe(15000);
    // Meta kg jan=2t + fev=2t = 4t/ano -> 5/4 = 125%; mês fev: 3/2 = 150%
    expect(ana.yearTargetPercent).toBe(125);
    expect(ana.monthTargetPercent).toBe(150);
  });

  it("meta e ano anterior entram uma única vez por mês/vendedor (múltiplas linhas no mês não inflam os %)", () => {
    // Mesmo vendedor com 2 linhas em 2026-02 (cidade/família): volume/valor somam,
    // mas meta_kg e previous_year_value_brl são por mês/vendedor — entram 1 vez.
    const snapshot = buildCommercialSnapshot([
      { competencia: "2026-02", canal: "Atacado", tipo_vendedor: "Interno", vendedor: "ATF - Ana", regiao: "Sul", cidade: "Curitiba", volume_kg: "1.000", valor_brl: "4.000", margin2_brl: "400", meta_kg: "2.000", meta_brl: "8.000", previous_year_value_brl: "10.000" },
      { competencia: "2026-02", canal: "Atacado", tipo_vendedor: "Interno", vendedor: "ATF - Ana", regiao: "Sul", cidade: "Porto Alegre", volume_kg: "1.000", valor_brl: "4.000", margin2_brl: "400", meta_kg: "2.000", meta_brl: "8.000", previous_year_value_brl: "10.000" },
    ]);
    const [ana] = snapshot.sellers;
    // Volume/valor somam as 2 linhas: 2t, R$ 8.000
    expect(ana.ytdVolume).toBe(2);
    expect(ana.ytdValue).toBe(8000);
    // Meta do mês entra 1 vez: 2t/2t = 100% (antes do fix: 50%)
    expect(ana.monthTargetPercent).toBe(100);
    expect(ana.yearTargetPercent).toBe(100);
    // YoY do vendedor: 8000/10000 - 1 = -20% (antes: 8000/20000 - 1 = -60%)
    const prevCell = ((ana.value / ana.previousYear) - 1) * 100;
    expect(prevCell).toBeCloseTo(-20, 6);
    // Canal idem: meta e comparativo contam 1 vez por vendedor/mês
    const [atacado] = snapshot.summaries;
    expect(atacado.targetPercent).toBe(100);
    expect(atacado.previousYear).toBeCloseTo(-20, 6);
  });

  it("merge de fatos: venda substitui a BASE e margem/meta âncora não somam venda", () => {
    const merged = mergeFactsIntoRows(
      [{ competencia: "2026-02", canal: "Atacado", vendedor: "ATF - Ana", volume_kg: "9.000", valor_brl: "99.000" }],
      [
        { competencia: "2026-01", canal: "Atacado", vendedor: "ATF - Ana", volume_kg: "1000", valor_brl: "4000", fonte_tipo: "sale" },
        { competencia: "2026-02", canal: "Atacado", vendedor: "ATF - Ana", volume_kg: "3000", valor_brl: "15000", fonte_tipo: "sale" },
        { competencia: "2026-02", canal: "Atacado", vendedor: "ATF - Ana", margin2_brl: "1500", fonte_tipo: "margin" },
        { competencia: "2026-02", canal: "Atacado", vendedor: "ATF - Ana", meta_kg: "2000", fonte_tipo: "target" },
      ],
    );
    const [ana] = buildCommercialSnapshot(merged).sellers;
    expect(ana.ytdVolume).toBe(4);
    expect(ana.ytdValue).toBe(19000);
    expect(ana.mtdVolume).toBe(3);
    expect(ana.margin2Percent).toBeCloseTo((1500 / 19000) * 100, 6);
    expect(ana.monthTargetPercent).toBe(150);
  });
});
