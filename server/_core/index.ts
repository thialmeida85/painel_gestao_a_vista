import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import multer from "multer";
import { checkCommercialDatabase, getCurrentCommercialSnapshot, getTvSettings, listCommercialFactsAsRows, listCommercialImports, recordCommercialImport, saveCurrentCommercialSnapshot, saveTvSettings, upsertCommercialFacts } from "../commercialDb";
import { createCommercialDemoSnapshot } from "../commercialDemo";
import { buildCommercialSnapshot, fetchCommercialRows, mergeFactsIntoRows } from "../commercialSync";
import { parseSpreadsheetBuffer } from "../spreadsheetImport";


const COMMERCIAL_SYNC_INTERVAL_MS = 15 * 60 * 1000;
let commercialSyncInProgress = false;

async function syncCommercialSnapshot() {
  if (commercialSyncInProgress) return null;
  commercialSyncInProgress = true;
  try {
    const baseRows = await fetchCommercialRows().catch(() => []);
    const factRows = await listCommercialFactsAsRows().catch(() => []);
    const merged = mergeFactsIntoRows(baseRows, factRows as never);
    const snapshot = buildCommercialSnapshot(merged.length ? merged : baseRows);
    const id = await saveCurrentCommercialSnapshot(snapshot);
    console.log(`[Commercial Sync] Snapshot ${id} atualizado com ${snapshot.sellers.length} vendedores.`);
    return { synced: true, snapshotId: id, rows: snapshot.sellers.length, updatedAt: snapshot.updatedAt };
  } finally {
    commercialSyncInProgress = false;
  }
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", async (_req, res) => res.json({ status: "ok", service: "painelgestao", database: await checkCommercialDatabase() }));
  app.get("/api/commercial", async (_req, res) => {
    try {
      const snapshot = await getCurrentCommercialSnapshot();
      return res.json({ snapshot: snapshot ?? createCommercialDemoSnapshot(), source: snapshot ? "neon" : "demo" });
    } catch (error) {
      console.error("[Commercial API] Failed to read snapshot:", error);
      return res.status(503).json({ error: "Não foi possível ler o snapshot comercial" });
    }
  });
  app.post("/api/commercial/sync", async (_req, res) => {
    try {
      const result = await syncCommercialSnapshot();
      if (!result) return res.status(409).json({ error: "Uma sincronização comercial já está em andamento" });
      return res.json(result);
    } catch (error) {
      console.error("[Commercial Sync] Failed to sync spreadsheet:", error);
      return res.status(503).json({ error: "Não foi possível sincronizar a planilha comercial" });
    }
  });
  const tvCounts = async () => {
    const snapshot = await getCurrentCommercialSnapshot().catch(() => null);
    return {
      internal: snapshot?.sellers.filter((seller) => seller.channel === "Atacado" && seller.sellerType === "Interno").length ?? 0,
      retail: snapshot?.sellers.filter((seller) => seller.channel === "Varejo").length ?? 0,
      representatives: snapshot?.sellers.filter((seller) => seller.channel === "Atacado" && seller.sellerType === "Representante").length ?? 0,
      regions: snapshot?.regions.length ?? 0,
    };
  };
  app.get("/api/tv-settings", async (_req, res) => res.json({ settings: await getTvSettings(await tvCounts()) }));
  app.put("/api/tv-settings", async (req, res) => {
    try {
      const settings = await saveTvSettings(req.body, await tvCounts());
      return res.json({ settings });
    } catch (error) {
      console.error("[TV Settings] Failed to save settings:", error);
      return res.status(503).json({ error: "Não foi possível salvar as configurações da TV" });
    }
  });
  app.get("/api/imports", async (_req, res) => res.json(await listCommercialImports()));
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 30 * 1024 * 1024 } });
  app.post("/api/imports/upload", upload.single("file"), async (req, res) => {
    const file = (req as { file?: { originalname: string; buffer: Buffer } }).file;
    if (!file) return res.status(400).json({ error: "Envie um arquivo (campo file)." });
    try {
      const parsed = parseSpreadsheetBuffer(file.originalname, file.buffer);
      const upserted = parsed.facts.length ? await upsertCommercialFacts(parsed.facts) : { inserted: 0, updated: 0 };
      await recordCommercialImport({
        filename: file.originalname, rowCount: parsed.accepted + parsed.rejected,
        headers: parsed.profiles, acceptedCount: parsed.accepted, rejectedCount: parsed.rejected,
      }).catch(() => null);
      const sync = await syncCommercialSnapshot().catch(() => null);
      return res.status(201).json({
        filename: file.originalname, accepted: parsed.accepted, rejected: parsed.rejected,
        rejectedByReason: parsed.rejectedByReason, profiles: parsed.profiles, sheets: parsed.sheets,
        inserted: upserted.inserted, updated: upserted.updated, synced: !!sync,
      });
    } catch (error) {
      console.error("[Commercial API] Upload failed:", error);
      return res.status(503).json({ error: "Não foi possível importar o arquivo. Verifique o formato e tente novamente." });
    }
  });
  app.post("/api/imports", async (req, res) => {
    const { filename, rowCount, headers } = req.body ?? {};
    if (typeof filename !== "string" || !filename || typeof rowCount !== "number" || rowCount < 1 || !Array.isArray(headers)) {
      return res.status(400).json({ error: "filename, rowCount e headers são obrigatórios" });
    }
    const required = ["competencia", "canal", "vendedor", "volume_kg", "valor_brl", "margin1_brl", "margin2_brl", "meta_kg"];
    const missing = required.filter((column) => !headers.includes(column));
    if (missing.length) return res.status(422).json({ error: "Colunas obrigatórias ausentes", missing });
    try {
      const persisted = await recordCommercialImport({ filename, rowCount, headers });
      return res.status(201).json({ filename, accepted: rowCount, rejected: 0, persisted });
    } catch (error) {
      console.error("[Commercial API] Failed to persist import:", error);
      return res.status(503).json({ error: "A importação foi validada, mas não pôde ser persistida no Neon" });
    }
  });
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  if (process.env.NODE_ENV === "development") await setupVite(app, server); else serveStatic(app);
  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on port ${port}`);
    void syncCommercialSnapshot().catch(error => console.error("[Commercial Sync] Failed to sync spreadsheet:", error));
    const timer = setInterval(() => {
      void syncCommercialSnapshot().catch(error => console.error("[Commercial Sync] Failed to sync spreadsheet:", error));
    }, COMMERCIAL_SYNC_INTERVAL_MS);
    timer.unref();
  });
}

startServer().catch(error => { console.error(error); process.exit(1); });
