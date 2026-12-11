import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { getDashboardSnapshot, recordImport } from "../dashboard";
import { checkCommercialDatabase, getCurrentCommercialSnapshot, listCommercialImports, recordCommercialImport } from "../commercialDb";

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", async (_req, res) => res.json({ status: "ok", service: "painelgestao", database: await checkCommercialDatabase() }));
  app.get("/api/platform/config.js", (_req, res) => res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript()));
  app.get("/api/dashboard", (_req, res) => res.json(getDashboardSnapshot()));
  app.get("/api/commercial", async (_req, res) => {
    try {
      const snapshot = await getCurrentCommercialSnapshot();
      return res.json({ snapshot, source: snapshot ? "neon" : "local" });
    } catch (error) {
      console.error("[Commercial API] Failed to read snapshot:", error);
      return res.status(503).json({ error: "Não foi possível ler o snapshot comercial" });
    }
  });
  app.get("/api/imports", async (_req, res) => res.json(await listCommercialImports()));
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
      return res.status(201).json({ filename, ...recordImport(rowCount), persisted });
    } catch (error) {
      console.error("[Commercial API] Failed to persist import:", error);
      return res.status(503).json({ error: "A importação foi validada, mas não pôde ser persistida no Neon" });
    }
  });
  registerOAuthRoutes(app);
  app.use("/api/trpc", createExpressMiddleware({ router: appRouter, createContext }));
  if (process.env.NODE_ENV === "development") await setupVite(app, server); else serveStatic(app);
  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
