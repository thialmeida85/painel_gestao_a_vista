import { ArrowLeft, Check, CheckCircle2, FileSpreadsheet, FileUp, Info, RefreshCw, Table2, UploadCloud, X, Zap, Clock3 } from "lucide-react";
import { ChangeEvent, useMemo, useState } from "react";
import { Link } from "wouter";
import { readTvSchedule, tvSchedule, tvSettingsKey } from "@/components/CommercialFrame";

type ImportLog = { id: number; filename: string; received: number; accepted: number; rejected: number; time: string; status: "ok" | "warning" };

const requiredColumns = ["competencia", "canal", "vendedor", "volume_kg", "valor_brl"];
const initialLogs: ImportLog[] = [];

function parseCsv(text: string) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return { headers: [], rows: [] };
  const headers = lines[0].split(/[;,]/).map((header) => header.trim().toLowerCase().replaceAll(" ", "_"));
  const rows = lines.slice(1).map((line) => line.split(/[;,]/).map((value) => value.trim()));
  return { headers, rows };
}

export default function Admin() {
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rowCount, setRowCount] = useState(0);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [logs, setLogs] = useState(initialLogs);
  const [isLoading, setIsLoading] = useState(false);
  const [durations, setDurations] = useState(() => Object.fromEntries(readTvSchedule().map((slide) => [slide.href, slide.duration])));
  const missingColumns = useMemo(() => requiredColumns.filter((column) => !headers.includes(column)), [headers]);

  const updateDuration = (href: string, value: string) => {
    const duration = Math.min(120, Math.max(5, Number(value) || 5));
    const next = { ...durations, [href]: duration };
    setDurations(next);
    window.localStorage.setItem(tvSettingsKey, JSON.stringify(next));
    window.dispatchEvent(new Event("painelgestao:tv-settings"));
  };

  const resetDurations = () => {
    window.localStorage.removeItem(tvSettingsKey);
    const next = Object.fromEntries(tvSchedule.map((slide) => [slide.href, slide.duration]));
    setDurations(next);
    window.dispatchEvent(new Event("painelgestao:tv-settings"));
  };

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
        setFeedback({ type: "error", text: "Para XLSX, use o menu Painel comercial na planilha Google: ele converte as abas, normaliza e registra erros sem criar snapshot demonstrativo." });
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
      const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date());
      setLogs((current) => [{ id: Date.now(), filename: fileName, received: rowCount, accepted: rowCount, rejected: 0, time, status: "ok" }, ...current]);
      setFeedback({ type: "success", text: `${rowCount} registros recebidos como pré-validação. A promoção para o painel ocorre pela BASE_COMERCIAL da planilha Google.` });
    } catch {
      setFeedback({ type: "error", text: "A API de ingestão não respondeu. O arquivo não foi promovido." });
    } finally {
      setIsLoading(false);
    }
  };

  return <main className="admin-shell"><header className="admin-header"><div className="brand-lockup"><div className="brand-mark"><Zap size={18} /></div><div><span className="brand-name">P/AV</span><span className="brand-subtitle">Console operacional</span></div></div><div className="admin-header-actions"><span className="admin-mode"><span className="live-dot" /> ambiente de configuração</span><Link href="/" className="back-link"><ArrowLeft size={15} /> Voltar para TV</Link></div></header><div className="admin-content"><div className="admin-intro"><div><p className="section-kicker">Administração <span>•</span> entrada de dados</p><h1>Atualizar a base operacional</h1><p>O fluxo oficial é: arquivos na pasta do Drive → aba <strong>BASE_COMERCIAL</strong> da planilha Google → Neon → TV. O upload abaixo serve apenas para pré-validar um CSV.</p></div><div className="admin-sync-card"><div className="sync-icon"><RefreshCw size={17} /></div><div><span>Fonte oficial</span><strong>Google Sheets · BASE_COMERCIAL</strong></div></div></div><section className="admin-card tv-settings-card"><div className="admin-card-heading"><div><p className="eyebrow">Configuração da TV</p><h2>Tempo de exibição por tela</h2></div><Clock3 size={20} /></div><p className="card-description">Defina quantos segundos cada tela permanece visível. A configuração é salva neste navegador e aplicada imediatamente ao modo fullscreen.</p><div className="tv-settings-grid">{tvSchedule.map((slide) => <label className="tv-setting" key={slide.href}><span>{slide.label}</span><div><input type="number" min="5" max="120" value={durations[slide.href]} onChange={(event) => updateDuration(slide.href, event.target.value)} /><b>segundos</b></div></label>)}</div><button type="button" className="secondary-button" onClick={resetDurations}>Restaurar tempos padrão</button></section><div className="admin-grid"><section className="admin-card upload-card"><div className="admin-card-heading"><div><p className="eyebrow">01 · pré-validação local</p><h2>Conferir CSV</h2></div><FileSpreadsheet size={20} /></div><label className="dropzone"><input type="file" accept=".csv" onChange={handleFile} /><div className="dropzone-icon"><FileUp size={21} /></div><strong>{fileName || "Escolha um CSV"}</strong><span>{fileName ? `${rowCount} linhas encontradas` : "XLSX é processado pelo importador da planilha Google"}</span></label>{feedback && <div className={`feedback feedback--${feedback.type}`}>{feedback.type === "success" ? <CheckCircle2 size={16} /> : <X size={16} />}{feedback.text}</div>}<div className="validation-block"><div className="validation-heading"><span>Campos canônicos</span><span>{headers.length ? `${requiredColumns.length - missingColumns.length}/${requiredColumns.length}` : "aguardando arquivo"}</span></div><div className="column-chips">{requiredColumns.map((column) => { const present = headers.includes(column); return <span key={column} className={present ? "chip chip--valid" : "chip"}>{present && <Check size={11} />}{column}</span>; })}</div></div><button className="primary-button" onClick={handleImport} disabled={isLoading || !fileName || missingColumns.length > 0 || rowCount === 0}>{isLoading ? <RefreshCw className="spin" size={16} /> : <UploadCloud size={16} />} {isLoading ? "Validando…" : "Registrar pré-validação"}</button></section><section className="admin-card contract-card"><div className="admin-card-heading"><div><p className="eyebrow">02 · contrato canônico</p><h2>BASE_COMERCIAL</h2></div><Table2 size={20} /></div><p className="card-description">O importador transforma nomes diferentes das fontes em um conjunto único de campos.</p><div className="data-table"><div className="data-table-head"><span>Campo</span><span>Exemplo</span><span>Regra</span></div>{[["competencia", "2026-11", "obrigatório"], ["canal", "Atacado/Varejo", "catálogo"], ["vendedor", "ATF - JULIO MELO", "identificador"], ["volume_kg", "84.176,36", "numérico"], ["valor_brl", "R$ 467.946,84", "numérico"]].map(([field, example, rule]) => <div className="data-table-row" key={field}><code>{field}</code><span>{example}</span><small>{rule}</small></div>)}</div><div className="info-callout"><Info size={15} /><span>Use o arquivo <strong>tools/importador-google-sheets.gs</strong> na planilha. Ele cria RAW, BASE, ERROS e LOG, preservando arquivo, aba e linha de origem.</span></div></section></div><section className="admin-card history-card"><div className="admin-card-heading"><div><p className="eyebrow">03 · rastreabilidade</p><h2>Histórico recente</h2></div><span className="history-count">{logs.length} pré-validações nesta sessão</span></div><div className="history-table"><div className="history-head"><span>Arquivo</span><span>Recebidos</span><span>Aceitos</span><span>Rejeitados</span><span>Horário</span><span>Status</span></div>{logs.map((log) => <div className="history-row" key={log.id}><div className="history-file"><FileSpreadsheet size={15} /><strong>{log.filename}</strong></div><span>{log.received}</span><span className="accepted">{log.accepted}</span><span className={log.rejected ? "rejected" : "muted-value"}>{log.rejected}</span><span>{log.time}</span><span className={`history-status ${log.status}`}>{log.status === "ok" ? <CheckCircle2 size={13} /> : <Info size={13} />}{log.status === "ok" ? "Concluída" : "Com alertas"}</span></div>)}</div></section></div></main>;
}
