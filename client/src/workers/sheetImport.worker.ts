/// <reference lib="webworker" />
import * as XLSX from "xlsx";
import { parseSellerMarginReport, parseSellerTargetReport } from "@/data/reportParsers";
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

function getSheetRows(fileData: ArrayBuffer, sheetName?: string, kind?: DatasetKind) {
  const workbook = XLSX.read(new Uint8Array(fileData), { type: "array", cellDates: true });
  const preferredSheet = kind === "margin" && workbook.SheetNames.includes("Por vendedor") ? "Por vendedor" : undefined;
  const selectedName = sheetName && workbook.SheetNames.includes(sheetName) ? sheetName : preferredSheet ?? workbook.SheetNames[0];
  if (!selectedName) throw new Error("O arquivo não contém abas legíveis.");
  const worksheet = workbook.Sheets[selectedName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, {
    defval: null,
    raw: true,
    blankrows: false,
  });
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
    header: 1,
    defval: null,
    raw: true,
    blankrows: true,
  });
  return { workbook, selectedName, rows, matrix };
}

workerScope.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const request = event.data;
  try {
    const { workbook, selectedName, rows, matrix } = getSheetRows(request.fileData, request.sheetName, request.kind);
    if (request.action === "preview") {
      const reportRows = request.kind === "sellerTargets"
        ? parseSellerTargetReport(matrix, request.fileName)
        : request.kind === "margin"
          ? parseSellerMarginReport(matrix, request.fileName)
          : null;
      const headers = reportRows
        ? request.kind === "sellerTargets"
          ? ["month", "channel", "seller", "region", "weightTarget", "globalWeightTarget"]
          : ["month", "channel", "seller", "region", "netRevenue", "contributionPct", "margin2Pct"]
        : rows.length ? Object.keys(rows[0]) : [];
      const sourceRows = reportRows ?? rows;
      const sample = sourceRows.slice(0, 7).map((row) =>
        Object.fromEntries(headers.map((header) => [header, safeCell(row[header])])),
      );
      workerScope.postMessage({
        type: "preview",
        fileName: request.fileName,
        sheetName: selectedName,
        sheetNames: workbook.SheetNames,
        headers,
        sample,
        rowCount: sourceRows.length,
      });
      return;
    }

    if (!request.kind || !request.mappings) throw new Error("Faltam o tipo de planilha ou os mapeamentos.");
    const selectedColumns = Object.entries(request.mappings).filter(([, header]) => Boolean(header));
    if (!selectedColumns.length) throw new Error("Selecione ao menos uma coluna para importar.");
    const parsedReportRows = request.kind === "sellerTargets"
      ? parseSellerTargetReport(matrix, request.fileName)
      : request.kind === "margin"
        ? parseSellerMarginReport(matrix, request.fileName)
        : null;
    const sourceRows = parsedReportRows ?? rows;
    const chunkSize = 1000;
    let imported = 0;
    let chunk: Record<string, CellValue>[] = [];

    sourceRows.forEach((sourceRow, index) => {
      const normalized: Record<string, CellValue> = {};
      for (const [field, header] of selectedColumns) {
        normalized[field] = safeCell(parsedReportRows ? sourceRow[field] : sourceRow[header]);
      }
      if (!Object.values(normalized).some((value) => value !== null && value !== "")) return;
      chunk.push(normalized);
      if (chunk.length >= chunkSize) {
        imported += chunk.length;
        workerScope.postMessage({ type: "chunk", rows: chunk, imported, total: sourceRows.length });
        chunk = [];
      }
      if (index > 0 && index % 5000 === 0) {
        workerScope.postMessage({ type: "progress", imported: imported + chunk.length, total: sourceRows.length });
      }
    });

    if (chunk.length) {
      imported += chunk.length;
      workerScope.postMessage({ type: "chunk", rows: chunk, imported, total: sourceRows.length });
    }
    workerScope.postMessage({ type: "done", imported, total: sourceRows.length, sheetName: selectedName });
  } catch (error) {
    workerScope.postMessage({ type: "error", message: error instanceof Error ? error.message : "Falha ao processar o arquivo." });
  }
};
