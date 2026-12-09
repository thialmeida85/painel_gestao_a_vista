/// <reference lib="webworker" />
import * as XLSX from "xlsx";
import type { CellValue, DatasetKind } from "@/data/types";

interface WorkerRequest {
  action: "preview" | "import";
  fileName: string;
  fileData: ArrayBuffer;
  sheetName?: string;
  kind?: DatasetKind;
  mappings?: Record<string, string>;
}

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

function safeCell(value: unknown): CellValue {
  if (value === null || value === undefined || value === "") return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return value;
  return String(value);
}

function getSheetRows(fileData: ArrayBuffer, sheetName?: string) {
  const workbook = XLSX.read(new Uint8Array(fileData), { type: "array", cellDates: true });
  const selectedName = sheetName && workbook.SheetNames.includes(sheetName) ? sheetName : workbook.SheetNames[0];
  if (!selectedName) throw new Error("O arquivo não contém abas legíveis.");
  const worksheet = workbook.Sheets[selectedName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: null,
    raw: true,
    blankrows: false,
  });
  return { workbook, selectedName, rows };
}

workerScope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    const { workbook, selectedName, rows } = getSheetRows(request.fileData, request.sheetName);
    if (request.action === "preview") {
      const headers = rows.length ? Object.keys(rows[0]) : [];
      const sample = rows.slice(0, 7).map((row) =>
        Object.fromEntries(headers.map((header) => [header, safeCell(row[header])])),
      );
      workerScope.postMessage({
        type: "preview",
        fileName: request.fileName,
        sheetName: selectedName,
        sheetNames: workbook.SheetNames,
        headers,
        sample,
        rowCount: rows.length,
      });
      return;
    }

    if (!request.kind || !request.mappings) throw new Error("Faltam o tipo de planilha ou os mapeamentos.");
    const selectedColumns = Object.entries(request.mappings).filter(([, header]) => Boolean(header));
    if (!selectedColumns.length) throw new Error("Selecione ao menos uma coluna para importar.");
    const chunkSize = 1000;
    let imported = 0;
    let chunk: Record<string, CellValue>[] = [];

    rows.forEach((sourceRow, index) => {
      const normalized: Record<string, CellValue> = {};
      for (const [field, header] of selectedColumns) normalized[field] = safeCell(sourceRow[header]);
      if (!Object.values(normalized).some((value) => value !== null && value !== "")) return;
      chunk.push(normalized);
      if (chunk.length >= chunkSize) {
        imported += chunk.length;
        workerScope.postMessage({ type: "chunk", rows: chunk, imported, total: rows.length });
        chunk = [];
      }
      if (index > 0 && index % 5000 === 0) {
        workerScope.postMessage({ type: "progress", imported: imported + chunk.length, total: rows.length });
      }
    });

    if (chunk.length) {
      imported += chunk.length;
      workerScope.postMessage({ type: "chunk", rows: chunk, imported, total: rows.length });
    }
    workerScope.postMessage({ type: "done", imported, total: rows.length, sheetName: selectedName });
  } catch (error) {
    workerScope.postMessage({ type: "error", message: error instanceof Error ? error.message : "Falha ao processar o arquivo." });
  }
};
