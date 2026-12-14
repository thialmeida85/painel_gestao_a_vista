import { ArrowLeft, Check, CheckCircle2, FileSpreadsheet, FileUp, Info, Pause, RefreshCw, Table2, UploadCloud, X, Zap, Clock3 } from "lucide-react";
import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { normalizeTvSettings, readLocalTvSettings, readTvSchedule, tvSchedule, tvSettingsEvent, tvSettingsKey, type TvSettings } from "@/lib/tvSettings";
import { useCommercialData } from "@/components/CommercialDataProvider";
import { isSupportedSpreadsheetFile, previewSpreadsheetFile } from "@/lib/spreadsheetPreview";

type ImportLog = { id: number; filename: string; received: number; accepted: number; rejected: number; time: string; status: "ok" | "warning" };

const requiredColumns = ["competencia", "canal", "vendedor", "volume_kg", "valor_brl"];
const columnAliases: Record<string, string[]> = {
  competencia: ["competencia", "mes", "mes referencia", "periodo", "data base", "referencia", "data venda", "data"],
  canal: ["canal", "mercado", "canal de venda"],
  vendedor: ["vendedor", "representante", "consultor", "colaborador", "nome do vendedor"],
  volume_kg: ["volume kg", "peso total", "peso", "volume", "kg", "quantidade kg", "peso liquido", "peso bruto"],
  valor_brl: ["valor brl", "valor total", "valor", "receita liquida", "receita", "faturamento", "valor venda", "total venda"],
};
const initialLogs: ImportLog[] = [];

function canonHeader(v: string): string {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function hasColumn(headers: string[], column: string): boolean {
  const wanted = (columnAliases[column] ?? [column]).map(canonHeader);
  const ch = headers.map(canonHeader);
  if (ch.some((c) => wanted.includes(c))) return true;
  return wanted.some((w) => ch.some((c) => c.length > 0 && (c.includes(w) || w.includes(c))));
}
function formatRejectedReasons(rejectedByReason?: Record<string, number>): string {
  if (!rejectedByReason) return "";
  const entries = Object.entries(rejectedByReason).filter(([, n]) => n > 0);
  if (!entries.length) return "";
  return ` Motivos: ${entries.map(([r, n]) => `${r} (${n})`).join(", ")}.`;
}

export default function Admin() {
  const [fileName, setFileName] = useState("");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rowCount, setRowCount] = useState(0);
  const [sheetInfo, setSheetInfo] = useState("");
  const fileRef = useRef<File | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [logs, setLogs] = useState(initialLogs);
  const [isLoading, setIsLoading] = useState(false);
  const { snapshot } = useCommercialData();
  const counts = useMemo(() => ({
    internal: snapshot.sellers.filter((seller) => seller.channel === "Atacado" && seller.sellerType === "Interno").length,
    retail: snapshot.sellers.filter((seller) => seller.channel === "Varejo").length,
    representatives: snapshot.sellers.filter((seller) => seller.channel === "Atacado" && seller.sellerType === "Representante").length,
    regions: snapshot.regions.length,
  }), [snapshot.sellers, snapshot.regions]);
  const [tvSettings, setTvSettings] = useState<TvSettings>(() => readLocalTvSettings(counts));
  const schedule = useMemo(() => readTvSchedule(counts, tvSettings), [counts, tvSettings]);
  const durations = tvSettings.durations;
  const missingColumns = useMemo(() => requiredColumns.filter((column) => !hasColumn(headers, column)), [headers]);

  const persistTvSettings = useCallback(async (next: TvSettings) => {
    const normalized = normalizeTvSettings(next, counts);
    setTvSettings(normalized);
    window.localStorage.setItem(tvSettingsKey, JSON.stringify(normalized));
    window.dispatchEvent(new Event(tvSettingsEvent));
    try {
      const response = await fetch("/api/tv-settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(normalized) });
      if (!response.ok) throw new Error("tv settings persistence failed");
      const result = (await response.json()) as { settings?: TvSettings | null };
      const saved = normalizeTvSettings(result.settings ?? normalized, counts);
      setTvSettings(saved);
      window.localStorage.setItem(tvSettingsKey, JSON.stringify(saved));
    } catch { /* mantém local até a TV sincronizar */ }
  }, [counts]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/tv-settings", { cache: "no-store" });
        if (!response.ok) return;
        const result = (await response.json()) as { settings?: TvSettings | null };
        if (!result.settings) return;
        const normalized = normalizeTvSettings(result.settings, counts);
        if (!active) return;
        setTvSettings(normalized);
        window.localStorage.setItem(tvSettingsKey, JSON.stringify(normalized));
      } catch { /* mantém local */ }
    };
    void load();
    return () => { active = false; };
  }, [counts]);

  const updateDuration = (href: string, value: string) => {
    void persistTvSettings({ ...tvSettings, durations: { ...tvSettings.durations, [href]: Number(value) || 5 } });
  };

  const updateSpeed = (value: string) => {
    void persistTvSettings({ ...tvSettings, speed: Number(value) || 1 });
  };

  const togglePaused = (href: string) => {
    const pausedSlides = tvSettings.pausedSlides.includes(href) ? tvSettings.pausedSlides.filter((slide) => slide !== href) : [...tvSettings.pausedSlides, href];
    void persistTvSettings({ ...tvSettings, pausedSlides });
  };

  const resetDurations = () => {
    const defaults = Object.fromEntries(tvSchedule.map((slide) => [slide.href, slide.duration]));
    void persistTvSettings({ durations: defaults, speed: 1, pausedSlides: [] });
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setFileName(file.name);
    setSheetInfo("");
    fileRef.current = file;
    setIsLoading(true);
    try {
      if (!isSupportedSpreadsheetFile(file)) {
        setHeaders([]);
        setRowCount(0);
        setFeedback({ type: "error", text: "Formato não suportado. Use CSV, XLSX, XLS, XLSM, XLSB, ODS ou TXT exportado de planilha." });
        return;
      }
      const preview = await previewSpreadsheetFile(file);
      setHeaders(preview.headers);
      setRowCount(preview.rowCount);
      setSheetInfo(preview.sheetCount > 1 ? `aba ${preview.sheetName} · ${preview.sheetCount} abas` : preview.sheetName);
      if (preview.rowCount === 0) {
        setFeedback({ type: "error", text: "O arquivo não tem linhas de dados para importar." });
      } else if (!preview.hasCommercialHeaders) {
        setFeedback({ type: "error", text: "Cabeçalhos comerciais não reconhecidos nesta aba. O servidor tentará detectar vendedor/volume/valor; confira os nomes das colunas." });
      }
    } catch {
      setHeaders([]);
      setRowCount(0);
      setFeedback({ type: "error", text: "Não foi possível ler o arquivo. Verifique o formato e tente novamente." });
    } finally {
      setIsLoading(false);
    }
  };

  const handleImport = async () => {
    const file = fileRef.current;
    if (!file) { setFeedback({ type: "error", text: "Selecione um arquivo de planilha (.csv, .xlsx, .xls, .xlsm, .xlsb ou .ods) para importar." }); return; }
    setIsLoading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch("/api/imports/upload", { method: "POST", body: form });
      if (!response.ok) throw new Error("Falha na API");
      const result = (await response.json()) as { accepted?: number; rejected?: number; profiles?: string[]; rejectedByReason?: Record<string, number>; inserted?: number; updated?: number };
      const accepted = result.accepted ?? 0;
      const rejected = result.rejected ?? 0;
      const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date());
      setLogs((current) => [{ id: Date.now(), filename: file.name, received: accepted + rejected, accepted, rejected, time, status: rejected ? "warning" : "ok" }, ...current]);
      setFeedback({
        type: accepted > 0 ? "success" : "error",
        text: accepted > 0
          ? `${accepted} linha(s) importada(s) e gravada(s) no banco${result.profiles?.length ? ` (${result.profiles.join(", ")})` : ""}${typeof result.inserted === "number" && typeof result.updated === "number" ? ` · ${result.inserted} nova(s), ${result.updated} atualizada(s)` : ""}.${formatRejectedReasons(result.rejectedByReason)} Reenviar o mesmo arquivo atualiza sem duplicar.`
          : `Nenhuma linha válida foi encontrada neste arquivo. Verifique o formato (Produção, MargemResumo, Metas, BASE_COMERCIAL ou planilha genérica com vendedor/volume/valor).${formatRejectedReasons(result.rejectedByReason)}`,
      });
    } catch {
      setFeedback({ type: "error", text: "A API de ingestão não respondeu. O arquivo não foi importado." });
    } finally {
      setIsLoading(false);
    }
  };

  return <main className="admin-shell"><header className="admin-header"><div className="brand-lockup"><div className="brand-mark"><Zap size={18} /></div><div><span className="brand-name">P/AV</span><span className="brand-subtitle">Console operacional</span></div></div><div className="admin-header-actions"><span className="admin-mode"><span className="live-dot" /> ambiente de configuração</span><Link href="/" className="back-link"><ArrowLeft size={15} /> Voltar para TV</Link></div></header><div className="admin-content"><div className="admin-intro"><div><p className="section-kicker">Administração <span>•</span> entrada de dados</p><h1>Atualizar a base operacional</h1><p>O fluxo oficial é: arquivos na pasta do Drive → aba <strong>BASE_COMERCIAL</strong> da planilha Google → Neon → TV. O upload abaixo lê <strong>CSV, XLSX, XLS, XLSM, XLSB, ODS ou TXT</strong> (qualquer planilha com vendedor, volume e valor) e grava direto no Neon.</p></div><div className="admin-sync-card"><div className="sync-icon"><RefreshCw size={17} /></div><div><span>Fonte oficial</span><strong>Google Sheets · BASE_COMERCIAL</strong></div></div></div><section className="admin-card tv-settings-card"><div className="admin-card-heading"><div><p className="eyebrow">Configuração da TV</p><h2>Velocidade e tempo por tela</h2></div><Clock3 size={20} /></div><p className="card-description">Defina a velocidade geral da rotação e quantos segundos cada tela fica visível. Marque “Pausar nesta tela” para a TV não sair dela até você retomar. As configurações são salvas no Neon e aplicadas a todas as TVs.</p><div className="tv-speed-row"><label className="tv-setting tv-speed-setting"><span>Velocidade geral da rotação</span><div><input type="number" min="0.25" max="3" step="0.25" value={tvSettings.speed} onChange={(event) => updateSpeed(event.target.value)} /><b>× (0,25 a 3)</b></div></label><div className="tv-speed-hint"><strong>{tvSettings.speed}×</strong><span>1× = tempos abaixo · 2× = metade do tempo</span></div></div><div className="tv-settings-grid">{schedule.map((slide) => { const paused = tvSettings.pausedSlides.includes(slide.href); return <div className={`tv-setting ${paused ? "is-paused" : ""}`} key={slide.href}><span>{slide.label}</span><div><input type="number" min="5" max="120" value={durations[slide.href] ?? slide.duration} onChange={(event) => updateDuration(slide.href, event.target.value)} /><b>segundos</b></div><button type="button" className={paused ? "tv-pause-toggle is-active" : "tv-pause-toggle"} onClick={() => togglePaused(slide.href)} aria-pressed={paused}><Pause size={12} />{paused ? "Pausada" : "Pausar nesta tela"}</button></div>; })}</div><button type="button" className="secondary-button" onClick={resetDurations}>Restaurar tempos padrão</button></section><div className="admin-grid"><section className="admin-card upload-card"><div className="admin-card-heading"><div><p className="eyebrow">01 · pré-validação local</p><h2>Conferir planilha</h2></div><FileSpreadsheet size={20} /></div><label className="dropzone"><input type="file" accept=".csv,.txt,.xlsx,.xls,.xlsm,.xlsb,.ods" onChange={handleFile} /><div className="dropzone-icon"><FileUp size={21} /></div><strong>{fileName || "Escolha uma planilha"}</strong><span>{fileName ? `${rowCount} linhas encontradas${sheetInfo ? ` · ${sheetInfo}` : ""}` : "CSV, XLSX, XLS, ODS ou TXT — qualquer aba com vendedor/volume/valor"}</span></label>{feedback && <div className={`feedback feedback--${feedback.type}`}>{feedback.type === "success" ? <CheckCircle2 size={16} /> : <X size={16} />}{feedback.text}</div>}<div className="validation-block"><div className="validation-heading"><span>Campos canônicos</span><span>{headers.length ? `${requiredColumns.length - missingColumns.length}/${requiredColumns.length}` : "aguardando arquivo"}</span></div><div className="column-chips">{requiredColumns.map((column) => { const present = hasColumn(headers, column); return <span key={column} className={present ? "chip chip--valid" : "chip"}>{present && <Check size={11} />}{column}</span>; })}</div></div><button className="primary-button" onClick={handleImport} disabled={isLoading || !fileName || rowCount === 0}>{isLoading ? <RefreshCw className="spin" size={16} /> : <UploadCloud size={16} />} {isLoading ? "Importando…" : "Importar planilha"}</button></section><section className="admin-card contract-card"><div className="admin-card-heading"><div><p className="eyebrow">02 · contrato canônico</p><h2>BASE_COMERCIAL</h2></div><Table2 size={20} /></div><p className="card-description">O importador transforma nomes diferentes das fontes em um conjunto único de campos.</p><div className="data-table"><div className="data-table-head"><span>Campo</span><span>Exemplo</span><span>Regra</span></div>{[["competencia", "2026-11", "obrigatório"], ["canal", "Atacado/Varejo", "catálogo"], ["vendedor", "ATF - JULIO MELO", "identificador"], ["volume_kg", "84.176,36", "numérico"], ["valor_brl", "R$ 467.946,84", "numérico"]].map(([field, example, rule]) => <div className="data-table-row" key={field}><code>{field}</code><span>{example}</span><small>{rule}</small></div>)}</div><div className="info-callout"><Info size={15} /><span>Use o arquivo <strong>tools/importador-google-sheets.gs</strong> na planilha. Ele cria RAW, BASE, ERROS e LOG, preservando arquivo, aba e linha de origem.</span></div></section></div><section className="admin-card history-card"><div className="admin-card-heading"><div><p className="eyebrow">03 · rastreabilidade</p><h2>Histórico recente</h2></div><span className="history-count">{logs.length} pré-validações nesta sessão</span></div><div className="history-table"><div className="history-head"><span>Arquivo</span><span>Recebidos</span><span>Aceitos</span><span>Rejeitados</span><span>Horário</span><span>Status</span></div>{logs.map((log) => <div className="history-row" key={log.id}><div className="history-file"><FileSpreadsheet size={15} /><strong>{log.filename}</strong></div><span>{log.received}</span><span className="accepted">{log.accepted}</span><span className={log.rejected ? "rejected" : "muted-value"}>{log.rejected}</span><span>{log.time}</span><span className={`history-status ${log.status}`}>{log.status === "ok" ? <CheckCircle2 size={13} /> : <Info size={13} />}{log.status === "ok" ? "Concluída" : "Com alertas"}</span></div>)}</div></section></div></main>;
}
