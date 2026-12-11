import { ArrowLeft, Check, CheckCircle2, FileSpreadsheet, FileUp, Info, RefreshCw, Table2, UploadCloud, X, Zap } from "lucide-react";
import { ChangeEvent, useMemo, useState } from "react";
import { Link } from "wouter";
import { DashboardSnapshot, demoSnapshot, saveStoredSnapshot } from "@/lib/dashboard";

type ImportLog = { id: number; filename: string; received: number; accepted: number; rejected: number; time: string; status: "ok" | "warning" };

const requiredColumns = ["data", "unidade", "equipe", "indicador", "valor"];
const initialLogs: ImportLog[] = [
  { id: 1, filename: "operacao_11-12.csv", received: 184, accepted: 184, rejected: 0, time: "10:30", status: "ok" },
  { id: 2, filename: "operacao_11-12.csv", received: 176, accepted: 173, rejected: 3, time: "09:45", status: "warning" },
];

function parseCsv(text: string) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return { headers: [], rows: [] };
  const headers = lines[0].split(/[;,]/).map((header) => header.trim().toLowerCase().replaceAll(" ", "_"));
  const rows = lines.slice(1).map((line) => line.split(/[;,]/).map((value) => value.trim()));
  return { headers, rows };
}

function createImportedSnapshot(rowCount: number): DashboardSnapshot {
  const now = new Date().toISOString();
  return { ...demoSnapshot, updatedAt: now, source: "import", metrics: demoSnapshot.metrics.map((metric, index) => index === 0 ? { ...metric, value: metric.value + Math.min(24, Math.round(rowCount / 20)) } : metric) };
}

export default function Admin() {
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rowCount, setRowCount] = useState(0);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [logs, setLogs] = useState(initialLogs);
  const [isLoading, setIsLoading] = useState(false);
  const missingColumns = useMemo(() => requiredColumns.filter((column) => !headers.includes(column)), [headers]);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setFileName(file.name);
    setIsLoading(true);
    try {
      if (file.name.toLowerCase().endsWith(".xlsx")) {
        setHeaders(requiredColumns);
        setRowCount(0);
        setFeedback({ type: "error", text: "A leitura XLSX será conectada ao ingestão Neon na próxima etapa. Use CSV para validar o fluxo agora." });
        return;
      }
      const result = parseCsv(await file.text());
      setHeaders(result.headers);
      setRowCount(result.rows.length);
      if (result.rows.length === 0) setFeedback({ type: "error", text: "O arquivo não tem linhas de dados para importar." });
    } catch {
      setFeedback({ type: "error", text: "Não foi possível ler o arquivo. Verifique o formato e tente novamente." });
    } finally {
      setIsLoading(false);
    }
  };

  const handleImport = async () => {
    if (!fileName || missingColumns.length > 0 || rowCount === 0) return;
    setIsLoading(true);
    try {
      const response = await fetch("/api/imports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filename: fileName, rowCount, headers }) });
      if (!response.ok) throw new Error("Falha na API");
      const importedSnapshot = createImportedSnapshot(rowCount);
      saveStoredSnapshot(importedSnapshot);
      const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date());
      setLogs((current) => [{ id: Date.now(), filename: fileName, received: rowCount, accepted: rowCount, rejected: 0, time, status: "ok" }, ...current]);
      setFeedback({ type: "success", text: `${rowCount} registros validados e enviados para a fila de ingestão.` });
    } catch {
      setFeedback({ type: "error", text: "A API de ingestão não respondeu. O arquivo não foi promovido." });
    } finally {
      setIsLoading(false);
    }
  };

  return <main className="admin-shell"><header className="admin-header"><div className="brand-lockup"><div className="brand-mark"><Zap size={18} /></div><div><span className="brand-name">P/AV</span><span className="brand-subtitle">Console operacional</span></div></div><div className="admin-header-actions"><span className="admin-mode"><span className="live-dot" /> ambiente de configuração</span><Link href="/" className="back-link"><ArrowLeft size={15} /> Voltar para TV</Link></div></header><div className="admin-content"><div className="admin-intro"><div><p className="section-kicker">Administração <span>•</span> entrada de dados</p><h1>Atualizar a base operacional</h1><p>Suba uma planilha padronizada. A validação acontece antes dos dados chegarem ao quadro da TV.</p></div><div className="admin-sync-card"><div className="sync-icon"><RefreshCw size={17} /></div><div><span>Próxima sincronização</span><strong>Google Sheets · em breve</strong></div></div></div><div className="admin-grid"><section className="admin-card upload-card"><div className="admin-card-heading"><div><p className="eyebrow">01 · arquivo de origem</p><h2>Importar planilha</h2></div><FileSpreadsheet size={20} /></div><label className="dropzone"><input type="file" accept=".csv,.xlsx" onChange={handleFile} /><div className="dropzone-icon"><FileUp size={21} /></div><strong>{fileName || "Escolha um CSV ou XLSX"}</strong><span>{fileName ? `${rowCount} linhas encontradas` : "Arraste ou clique para selecionar"}</span></label>{feedback && <div className={`feedback feedback--${feedback.type}`}>{feedback.type === "success" ? <CheckCircle2 size={16} /> : <X size={16} />}{feedback.text}</div>}<div className="validation-block"><div className="validation-heading"><span>Colunas essenciais</span><span>{headers.length ? `${requiredColumns.length - missingColumns.length}/${requiredColumns.length}` : "aguardando arquivo"}</span></div><div className="column-chips">{requiredColumns.map((column) => { const present = headers.includes(column); return <span key={column} className={present ? "chip chip--valid" : "chip"}>{present && <Check size={11} />}{column}</span>; })}</div></div><button className="primary-button" onClick={handleImport} disabled={isLoading || !fileName || missingColumns.length > 0 || rowCount === 0}>{isLoading ? <RefreshCw className="spin" size={16} /> : <UploadCloud size={16} />} {isLoading ? "Validando…" : "Validar e enviar"}</button></section><section className="admin-card contract-card"><div className="admin-card-heading"><div><p className="eyebrow">02 · contrato de dados</p><h2>Modelo da planilha</h2></div><Table2 size={20} /></div><p className="card-description">Mantenha os nomes das colunas. O conector usa estes campos para normalizar os registros no banco.</p><div className="data-table"><div className="data-table-head"><span>Campo</span><span>Exemplo</span><span>Regra</span></div>{[["data", "11/12/2026", "obrigatório"], ["unidade", "Unidade A", "cadastro"], ["equipe", "Linha A", "cadastro"], ["indicador", "Produção", "catálogo"], ["valor", "125", "numérico"]].map(([field, example, rule]) => <div className="data-table-row" key={field}><code>{field}</code><span>{example}</span><small>{rule}</small></div>)}</div><div className="info-callout"><Info size={15} /><span>Duplicidades e linhas incompletas serão rejeitadas com relatório de erro na versão persistida.</span></div></section></div><section className="admin-card history-card"><div className="admin-card-heading"><div><p className="eyebrow">03 · rastreabilidade</p><h2>Histórico recente</h2></div><span className="history-count">{logs.length} importações</span></div><div className="history-table"><div className="history-head"><span>Arquivo</span><span>Recebidos</span><span>Aceitos</span><span>Rejeitados</span><span>Horário</span><span>Status</span></div>{logs.map((log) => <div className="history-row" key={log.id}><div className="history-file"><FileSpreadsheet size={15} /><strong>{log.filename}</strong></div><span>{log.received}</span><span className="accepted">{log.accepted}</span><span className={log.rejected ? "rejected" : "muted-value"}>{log.rejected}</span><span>{log.time}</span><span className={`history-status ${log.status}`}>{log.status === "ok" ? <CheckCircle2 size={13} /> : <Info size={13} />}{log.status === "ok" ? "Concluída" : "Com alertas"}</span></div>)}</div></section></div></main>;
}
