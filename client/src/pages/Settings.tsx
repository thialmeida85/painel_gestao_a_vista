import { useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, Check, FileSpreadsheet, LoaderCircle, Save, Trash2, Upload, X } from "lucide-react";
import { DATASET_DEFINITIONS, DEFAULT_SETTINGS, getDefinition, suggestMappings, type DatasetKind, type ImportedDataset, type LocalSettings, type NormalizedRow } from "@/data/types";
import { clearDatasets, deleteDataset, getAllDatasets, getLocalSettings, saveDataset, saveLocalSettings } from "@/storage/localStore";

interface PreviewResult {
  fileName: string;
  sheetName: string;
  sheetNames: string[];
  headers: string[];
  sample: NormalizedRow[];
  rowCount: number;
}

function ImportCard({ kind, current, onImported }: {
  kind: DatasetKind;
  current?: ImportedDataset;
  onImported: () => void;
}) {
  const definition = getDefinition(kind);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [mappings, setMappings] = useState<Record<string, string>>({});
  const [selectedSheet, setSelectedSheet] = useState("");
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const inspectFile = async (selectedFile: File, sheetName?: string) => {
    setLoadingPreview(true);
    setError("");
    setSuccess("");
    const worker = new Worker(new URL("../workers/sheetImport.worker.ts", import.meta.url), { type: "module" });
    const fileData = await selectedFile.arrayBuffer();
    worker.onmessage = (event: MessageEvent) => {
      const result = event.data;
      if (result.type === "preview") {
        const next = result as PreviewResult;
        setPreview(next);
        setSelectedSheet(next.sheetName);
        setMappings(suggestMappings(kind, next.headers));
        setLoadingPreview(false);
        worker.terminate();
      } else if (result.type === "error") {
        setError(result.message ?? "Não foi possível ler o arquivo.");
        setLoadingPreview(false);
        worker.terminate();
      }
    };
    worker.onerror = () => {
      setError("Falha ao ler a planilha. Confira o formato do arquivo e tente novamente.");
      setLoadingPreview(false);
      worker.terminate();
    };
    worker.postMessage({ action: "preview", fileName: selectedFile.name, fileData, sheetName, kind }, [fileData]);
  };

  const handleFile = async (selectedFile?: File) => {
    setFile(selectedFile ?? null);
    setPreview(null);
    setMappings({});
    setSelectedSheet("");
    setError("");
    setSuccess("");
    if (selectedFile) await inspectFile(selectedFile);
  };

  const handleSheetChange = async (sheetName: string) => {
    setSelectedSheet(sheetName);
    if (file) await inspectFile(file, sheetName);
  };

  const requiredMissing = useMemo(() => {
    if (!preview) return [];
    return definition.fields.filter((field) => field.required && !mappings[field.key]).map((field) => field.label);
  }, [definition.fields, mappings, preview]);

  const importSelectedFile = async () => {
    if (!file || !preview) return;
    if (requiredMissing.length) {
      setError(`Mapeie os campos obrigatórios: ${requiredMissing.join(", ")}.`);
      return;
    }
    setImporting(true);
    setProgress(0);
    setError("");
    setSuccess("");
    const worker = new Worker(new URL("../workers/sheetImport.worker.ts", import.meta.url), { type: "module" });
    const importedRows: NormalizedRow[] = [];
    const fileData = await file.arrayBuffer();
    worker.onmessage = async (event: MessageEvent) => {
      const result = event.data;
      if (result.type === "chunk") {
        importedRows.push(...(result.rows as NormalizedRow[]));
        setProgress(Math.round((result.imported / Math.max(1, result.total)) * 100));
      } else if (result.type === "progress") {
        setProgress(Math.round((result.imported / Math.max(1, result.total)) * 100));
      } else if (result.type === "done") {
        try {
          const dataset: ImportedDataset = {
            kind,
            fileName: file.name,
            importedAt: new Date().toISOString(),
            rowCount: importedRows.length,
            mappings,
            rows: importedRows,
          };
          await saveDataset(dataset);
          setSuccess(`${importedRows.length.toLocaleString("pt-BR")} linhas importadas para este navegador.`);
          setImporting(false);
          setProgress(100);
          onImported();
        } catch (saveError) {
          setError(saveError instanceof Error ? saveError.message : "O navegador não conseguiu salvar estes dados.");
          setImporting(false);
        } finally {
          worker.terminate();
        }
      } else if (result.type === "error") {
        setError(result.message ?? "Falha ao processar a planilha.");
        setImporting(false);
        worker.terminate();
      }
    };
    worker.onerror = () => {
      setError("Falha ao processar a planilha. Tente novamente com uma cópia XLSX ou CSV.");
      setImporting(false);
      worker.terminate();
    };
    worker.postMessage({ action: "import", fileName: file.name, fileData, kind, mappings, sheetName: selectedSheet }, [fileData]);
  };

  const removeDataset = async () => {
    if (!window.confirm(`Apagar os dados locais de “${definition.title}” deste navegador?`)) return;
    await deleteDataset(kind);
    setSuccess("");
    onImported();
  };

  return (
    <section className="import-card">
      <div className="import-card-heading">
        <div className="import-icon"><FileSpreadsheet size={19} /></div>
        <div className="import-title-group">
          <h3>{definition.title}</h3>
          <p>{definition.description}</p>
        </div>
        {current && <span className="saved-pill"><Check size={13} /> Importada</span>}
      </div>

      {current && (
        <div className="dataset-current">
          <div><strong>{current.fileName}</strong><span>{current.rowCount.toLocaleString("pt-BR")} linhas · {new Date(current.importedAt).toLocaleString("pt-BR")}</span></div>
          <button type="button" className="icon-button danger" onClick={removeDataset} aria-label={`Apagar ${definition.title}`}><Trash2 size={16} /></button>
        </div>
      )}

      <label className="file-drop">
        <input type="file" accept=".xlsx,.xls,.csv" onChange={(event) => void handleFile(event.target.files?.[0])} />
        <Upload size={18} />
        <span>{file ? file.name : "Selecionar arquivo XLSX ou CSV"}</span>
        <small>O arquivo será lido e guardado somente neste navegador.</small>
      </label>

      {loadingPreview && <div className="progress-note"><LoaderCircle className="spin" size={16} /> Lendo cabeçalhos e amostra…</div>}

      {preview && !loadingPreview && (
        <div className="mapping-area">
          {preview.sheetNames.length > 1 && (
            <label className="field-control"><span>Aba da planilha</span><select value={selectedSheet} onChange={(event) => void handleSheetChange(event.target.value)}>{preview.sheetNames.map((sheet) => <option key={sheet} value={sheet}>{sheet}</option>)}</select></label>
          )}
          <div className="preview-meta"><span>{preview.sheetName}</span><span>{preview.rowCount.toLocaleString("pt-BR")} linhas</span><span>{preview.headers.length} colunas</span></div>
          <div className="mapping-grid">
            {definition.fields.map((field) => (
              <label className="field-control" key={field.key}>
                <span>{field.label}{field.required && <em>Obrigatório</em>}</span>
                <select value={mappings[field.key] ?? ""} onChange={(event) => setMappings((currentMap) => ({ ...currentMap, [field.key]: event.target.value }))}>
                  <option value="">— Não mapear —</option>
                  {preview.headers.map((header, index) => <option key={`${header}-${index}`} value={header}>{header}</option>)}
                </select>
                {field.help && <small>{field.help}</small>}
              </label>
            ))}
          </div>
          <div className="import-actions">
            <button type="button" className="button-primary" onClick={() => void importSelectedFile()} disabled={importing || loadingPreview || requiredMissing.length > 0}>
              {importing ? <><LoaderCircle className="spin" size={16} /> Importando {progress}%</> : <><Upload size={16} /> Importar neste dispositivo</>}
            </button>
            {current && <span>Uma nova importação substitui a planilha local atual deste tipo.</span>}
          </div>
          {importing && <div className="import-progress"><span style={{ width: `${progress}%` }} /></div>}
        </div>
      )}
      {error && <div className="inline-message error-message"><X size={15} />{error}</div>}
      {success && <div className="inline-message success-message"><Check size={15} />{success}</div>}
    </section>
  );
}

export default function Settings() {
  const [datasets, setDatasets] = useState<Partial<Record<DatasetKind, ImportedDataset>>>({});
  const [settings, setSettings] = useState<LocalSettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);

  const reloadDatasets = async () => setDatasets(await getAllDatasets());
  const clearAllDatasets = async () => {
    if (!window.confirm("Apagar todas as planilhas e dados locais deste navegador?")) return;
    await clearDatasets();
    await reloadDatasets();
  };
  useEffect(() => {
    void Promise.all([getAllDatasets().then(setDatasets), Promise.resolve(getLocalSettings()).then(setSettings)]).finally(() => setLoading(false));
  }, []);

  const updateSettings = (patch: Partial<LocalSettings>) => {
    setSettings((current) => ({ ...current, ...patch }));
    setSaved(false);
  };

  const saveSettings = () => {
    saveLocalSettings(settings);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2500);
  };

  return (
    <main className="settings-page">
      <header className="settings-header">
        <Link href="/" className="back-link"><ArrowLeft size={17} /> Voltar ao painel</Link>
        <div className="settings-heading"><span className="eyebrow">CONTROLE LOCAL</span><h1>Configurações do painel</h1><p>Importe planilhas e ajuste a rotação neste computador.</p></div>
      </header>

      <section className="settings-panel storage-callout">
        <div className="storage-dot" />
        <div><strong>Os dados ficam neste navegador.</strong><span>Não são enviados ao servidor e não aparecem automaticamente em outro computador. Reimporte os arquivos se trocar de navegador ou limpar os dados locais.</span></div>
        {Object.keys(datasets).length > 0 && (
          <button type="button" className="icon-button danger" onClick={() => void clearAllDatasets()} aria-label="Apagar todas as planilhas locais" title="Apagar todas as planilhas locais">
            <Trash2 size={16} />
          </button>
        )}
      </section>

      <div className="section-heading"><div><span className="eyebrow">FONTES DE DADOS</span><h2>Importar planilhas</h2></div><span className="section-note">XLSX · XLS · CSV</span></div>
      <div className="import-grid">
        {DATASET_DEFINITIONS.map((definition) => <ImportCard key={definition.kind} kind={definition.kind} current={datasets[definition.kind]} onImported={() => void reloadDatasets()} />)}
      </div>

      <section className="settings-panel settings-options">
        <div className="section-heading"><div><span className="eyebrow">MODO TV</span><h2>Rotação e relatórios incorporados</h2></div></div>
        <div className="settings-row">
          <label className="field-control"><span>Tempo por tela (segundos)</span><input type="number" min={10} max={600} value={settings.rotationSeconds} onChange={(event) => updateSettings({ rotationSeconds: Math.min(600, Math.max(10, Number(event.target.value) || 30)) })} /></label>
          <label className="field-control"><span>Retomar após inatividade (segundos)</span><input type="number" min={15} max={900} value={settings.idleSeconds} onChange={(event) => updateSettings({ idleSeconds: Math.min(900, Math.max(15, Number(event.target.value) || 120)) })} /></label>
        </div>
        <div className="looker-settings">
          <h3>Links do Looker Studio — opcionais</h3>
          <p>Adicione links de relatórios publicados com incorporação permitida. A tela nativa continua disponível quando não houver link.</p>
          {Array.from({ length: 5 }, (_, index) => (
            <label className="field-control" key={index}><span>Tela {index} · {[
              "Vendas e conversão", "Atendimento, visitas e NPS", "Rankings comerciais", "Evolução e crescimento", "Reativação e carteira inativa",
            ][index]}</span><input type="url" placeholder="https://lookerstudio.google.com/embed/reporting/..." value={settings.lookerUrls[String(index)] ?? ""} onChange={(event) => updateSettings({ lookerUrls: { ...settings.lookerUrls, [String(index)]: event.target.value } })} /></label>
          ))}
        </div>
        <div className="settings-save-row"><span>Preferências salvas neste navegador.</span><button type="button" className="button-primary" onClick={saveSettings}><Save size={16} />{saved ? "Salvo" : "Salvar configurações"}</button></div>
      </section>
      {loading && <div className="settings-loading"><LoaderCircle className="spin" size={16} /> Lendo armazenamento local…</div>}
    </main>
  );
}
