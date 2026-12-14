import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { parseSpreadsheetBuffer } from "./spreadsheetImport";

function xlsxBuffer(sheetName: string, rows: unknown[][]): Buffer {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

describe("parseSpreadsheetBuffer (ingestao generica)", () => {
  it("le XLSX generico em qualquer aba, com aliases de cabecalho", () => {
    const buf = xlsxBuffer("Planilha1", [
      ["Nome do Vendedor", "Canal", "Peso Total", "Faturamento", "Data"],
      ["ATF - JULIO MELO", "Atacado", 84176.36, 467946.84, "2026-11-15"],
      ["VARE - MARIA", "Varejo", 1200, 5400, "2026-11-03"],
    ]);
    const result = parseSpreadsheetBuffer("vendas-novembro.xlsx", buf);
    expect(result.profiles).toContain("base_comercial");
    expect(result.accepted).toBe(2);
    expect(result.rejected).toBe(0);
    const julio = result.facts.find((f) => f.vendedor.includes("JULIO"));
    expect(julio).toMatchObject({ canal: "Atacado", competencia: "2026-11", volumeKg: 84176.36, valorBrl: 467946.84 });
  });

  it("usa a competencia do nome do arquivo quando nao ha coluna", () => {
    const buf = xlsxBuffer("Dados", [
      ["Vendedor", "Volume (kg)", "Valor (R$)"],
      ["Ana Silva", 1000, 5000],
      ["Bruno Lima", 2000, 9000],
    ]);
    const result = parseSpreadsheetBuffer("relatorio-2026-11.xlsx", buf);
    expect(result.accepted).toBe(2);
    expect(result.facts.every((f) => f.competencia === "2026-11")).toBe(true);
  });

  it("le CSV com aspas, virgulas dentro de campo e delimitador ponto-e-virgula", () => {
    const csv = 'competencia;canal;vendedor;volume_kg;valor_brl\n2026-11;Atacado;"ATF - MELO, JULIO";"84.176,36";"467.946,84"\n';
    const result = parseSpreadsheetBuffer("base.csv", Buffer.from(csv, "utf-8"));
    expect(result.accepted).toBe(1);
    expect(result.facts[0]).toMatchObject({ competencia: "2026-11", canal: "Atacado", volumeKg: 84176.36, valorBrl: 467946.84 });
    expect(result.facts[0].vendedor).toContain("MELO");
  });

  it("rejeita linha sem competencia sem bloquear as demais", () => {
    const buf = xlsxBuffer("Qualquer", [
      ["competencia", "canal", "vendedor", "volume_kg", "valor_brl"],
      ["2026-11", "Varejo", "Ana", 1000, 5000],
      ["", "Varejo", "Sem Mes", 500, 2000],
    ]);
    const result = parseSpreadsheetBuffer("vendas.xlsx", buf);
    expect(result.accepted).toBe(1);
    expect(result.rejectedByReason.competencia_invalida).toBe(1);
  });

  it("retorna recuperacao graciosa para buffer invalido", () => {
    const result = parseSpreadsheetBuffer("lixo.xlsx", Buffer.from("nao e planilha"));
    expect(result.accepted).toBe(0);
    expect(result.rejected).toBe(1);
    expect(Object.keys(result.rejectedByReason).length).toBeGreaterThan(0);
  });
});
