import { describe, expect, it } from "vitest";
import { isSupportedSpreadsheetFile, previewSpreadsheetFile } from "./spreadsheetPreview";

describe("previewSpreadsheetFile", () => {
  it("aceita formatos de planilha comuns e rejeita outros", () => {
    for (const name of ["a.csv", "a.xlsx", "a.xls", "a.xlsm", "a.xlsb", "a.ods", "a.txt"]) {
      expect(isSupportedSpreadsheetFile(new File(["x"], name))).toBe(true);
    }
    expect(isSupportedSpreadsheetFile(new File(["x"], "a.pdf"))).toBe(false);
    expect(isSupportedSpreadsheetFile(new File(["x"], "a.zip"))).toBe(false);
  });

  it("le cabecalhos comerciais de CSV com aspas e ponto-e-virgula", async () => {
    const csv = 'competencia;canal;vendedor;volume_kg;valor_brl\n2026-11;Varejo;"Ana; Silva";1000;5000\n';
    const preview = await previewSpreadsheetFile(new File([csv], "base.csv"));
    expect(preview.hasCommercialHeaders).toBe(true);
    expect(preview.rowCount).toBe(1);
    expect(preview.headers).toContain("vendedor");
  });
});
