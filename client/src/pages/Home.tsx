import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowRight, BarChart3, CirclePause, CirclePlay, Expand, FileSpreadsheet, Maximize, Moon, Settings2, Sun } from "lucide-react";
import DashboardScreen from "@/components/dashboard/DashboardScreens";
import { calculateDashboard } from "@/data/analytics";
import type { DatasetKind, ImportedDataset, LocalSettings } from "@/data/types";
import { DEFAULT_SETTINGS } from "@/data/types";
import { getAllDatasets, getLocalSettings } from "@/storage/localStore";
import { useTheme } from "@/contexts/ThemeContext";

const SCREENS = [
  { title: "Vendas & Conversão", short: "Vendas", code: "01" },
  { title: "Atendimento, Visitas & NPS", short: "Atendimento", code: "02" },
  { title: "Rankings Comerciais", short: "Rankings", code: "03" },
  { title: "Evolução & Crescimento", short: "Evolução", code: "04" },
  { title: "Reativação & Carteira Inativa", short: "Carteira", code: "05" },
];

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 });
const tonnes = (value: number | null) => value === null ? "—" : `${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} t`;
const percent = (value: number | null) => value === null ? "—" : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

export default function Home() {
  const { theme, toggleTheme } = useTheme();
  const [datasets, setDatasets] = useState<Partial<Record<DatasetKind, ImportedDataset>>>({});
  const [settings, setSettings] = useState<LocalSettings>(DEFAULT_SETTINGS);
  const [screen, setScreen] = useState(0);
  const [selectedMonth, setSelectedMonth] = useState<string | undefined>();
  const [paused, setPaused] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [frameVersions, setFrameVersions] = useState<number[]>([0, 0, 0, 0, 0]);
  const [clock, setClock] = useState(() => new Date());
  const idleTimeout = useRef<number | null>(null);
  const contentAreaRef = useRef<HTMLDivElement>(null);
  const screenRef = useRef(screen);
  const lookerUrlsRef = useRef(settings.lookerUrls);
  screenRef.current = screen;
  lookerUrlsRef.current = settings.lookerUrls;
  const model = useMemo(() => calculateDashboard(datasets, selectedMonth), [datasets, selectedMonth]);
  const configuredFrames = Object.values(settings.lookerUrls).filter((url) => url?.trim()).length;

  const pauseForActivity = useCallback(() => {
    setPaused(true);
    if (idleTimeout.current !== null) window.clearTimeout(idleTimeout.current);
    idleTimeout.current = window.setTimeout(() => {
      setPaused(false);
      idleTimeout.current = null;
    }, Math.max(15, settings.idleSeconds) * 1000);
  }, [settings.idleSeconds]);

  useEffect(() => {
    let active = true;
    Promise.all([getAllDatasets(), Promise.resolve(getLocalSettings())]).then(([savedDatasets, savedSettings]) => {
      if (!active) return;
      setDatasets(savedDatasets);
      setSettings(savedSettings);
      setLoaded(true);
    }).catch((error: unknown) => {
      if (!active) return;
      setLoadError(error instanceof Error ? error.message : "Erro desconhecido ao ler os dados locais.");
      setLoaded(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (model.latestDataMonth && (!selectedMonth || !model.months.includes(selectedMonth))) {
      setSelectedMonth(model.latestDataMonth);
    } else if (!selectedMonth && model.month) {
      setSelectedMonth(model.month);
    }
  }, [model.latestDataMonth, model.month, model.months, selectedMonth]);

  useEffect(() => {
    const interval = window.setInterval(() => setClock(new Date()), 15_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (paused) return;
    const interval = window.setInterval(() => setScreen((current) => (current + 1) % SCREENS.length), Math.max(10, settings.rotationSeconds) * 1000);
    return () => window.clearInterval(interval);
  }, [paused, settings.rotationSeconds]);

  useEffect(() => {
    window.addEventListener("pointerdown", pauseForActivity, { passive: true });
    window.addEventListener("keydown", pauseForActivity);
    return () => {
      window.removeEventListener("pointerdown", pauseForActivity);
      window.removeEventListener("keydown", pauseForActivity);
      if (idleTimeout.current !== null) window.clearTimeout(idleTimeout.current);
    };
  }, [pauseForActivity]);

  useEffect(() => {
    if (!configuredFrames) return;
    const interval = window.setInterval(() => {
      setFrameVersions((versions) => versions.map((version, index) => index === screenRef.current || !lookerUrlsRef.current[String(index)] ? version : version + 1));
    }, 15 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [configuredFrames]);

  const resumeRotation = () => {
    if (idleTimeout.current !== null) window.clearTimeout(idleTimeout.current);
    idleTimeout.current = null;
    setPaused(false);
  };
  const goTo = (index: number) => {
    setScreen((index + SCREENS.length) % SCREENS.length);
    pauseForActivity();
  };
  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      // O navegador pode bloquear tela cheia fora de uma ação direta do usuário.
    }
  };

  const importedAt = model.importedAt ? new Date(model.importedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "Sem importação";
  const dateLabel = model.month ? new Date(`${model.month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }) : "Sem período";
  const monthOptions = model.months.length ? model.months : model.month ? [model.month] : [];
  const validFrameUrls = SCREENS.map((_, index) => {
    const url = settings.lookerUrls[String(index)]?.trim() ?? "";
    return /^https:\/\//i.test(url) ? url : "";
  });
  const activeLookerFrame = Boolean(validFrameUrls[screen]);

  useEffect(() => {
    if (!loaded || paused || activeLookerFrame || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const content = contentAreaRef.current?.querySelector<HTMLElement>(".screen-content");
    if (!content) return;

    content.scrollTop = 0;
    let interval: number | null = null;
    let pauseTimeout: number | null = null;
    const startScrolling = () => {
      interval = window.setInterval(() => {
        const maxScroll = content.scrollHeight - content.clientHeight;
        if (maxScroll <= 1) return;
        if (content.scrollTop >= maxScroll - 1) {
          if (interval !== null) window.clearInterval(interval);
          pauseTimeout = window.setTimeout(() => {
            content.scrollTop = 0;
            startScrolling();
          }, 1500);
          return;
        }
        content.scrollTop = Math.min(maxScroll, content.scrollTop + 1);
      }, 40);
    };
    startScrolling();

    return () => {
      if (interval !== null) window.clearInterval(interval);
      if (pauseTimeout !== null) window.clearTimeout(pauseTimeout);
    };
  }, [activeLookerFrame, loaded, paused, screen]);

  return <main className={`tv-shell ${paused ? "is-manual" : "is-running"}`}>
    <header className="tv-header">
      <div className="brand-block">
        <img
          className="brand-logo"
          src={theme === "dark" ? "/brand/logo-grupo-abr-dark.png" : "/brand/logo-grupo-abr-light.png"}
          alt="Grupo ABR - Seu parceiro de aço"
        />
        <div className="brand-name"><span>PAINEL</span><strong>COMERCIAL</strong></div>
        <span className="brand-divider" />
        <div className="live-status"><span className={`live-dot ${paused ? "paused" : ""}`} />{paused ? "MANUAL" : "AO VIVO"}</div>
      </div>
      <div className="header-center">
        <div className="screen-number">TELA {SCREENS[screen].code}</div>
        <div className="screen-title">{SCREENS[screen].title}</div>
        <div className="last-sync"><span className={`sync-dot ${loadError ? "sync-error" : ""}`} />{loadError ? "Falha ao carregar dados locais" : model.importedAt ? `Importado ${importedAt}` : "Aguardando importação local"}</div>
      </div>
      <div className="header-actions">
        <div className="clock-block"><strong>{clock.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</strong><span>{clock.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}</span></div>
        <button type="button" className="header-icon-button theme-toggle" onClick={toggleTheme} aria-label={theme === "light" ? "Ativar modo escuro" : "Ativar modo claro"} aria-pressed={theme === "dark"} title={theme === "light" ? "Ativar modo escuro" : "Ativar modo claro"}>
          {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
          <span>{theme === "light" ? "Modo escuro" : "Modo claro"}</span>
        </button>
        <Link href="/configuracoes" className="header-icon-button" aria-label="Abrir configurações"><Settings2 size={18} /><span>Configurar</span></Link>
      </div>
    </header>

    <section className="ticker-bar">
      <div className="ticker-period"><span>PERÍODO</span><select aria-label="Selecionar mês dos dados" value={selectedMonth ?? ""} onChange={(event) => setSelectedMonth(event.target.value)} disabled={!monthOptions.length}>{monthOptions.map((month) => <option key={month} value={month}>{new Date(`${month}-01T12:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "numeric" })}</option>)}</select></div>
      <div className="ticker-item"><span>FATURAMENTO</span><strong>{model.revenue === null ? "—" : money.format(model.revenue)}</strong></div>
      <div className="ticker-item"><span>PESO TOTAL</span><strong>{tonnes(model.weight)}</strong></div>
      <div className="ticker-item"><span>META GLOBAL</span><strong>{percent(model.targetRevenue && model.revenue !== null ? model.revenue / model.targetRevenue * 100 : null)}</strong></div>
      <div className="ticker-context"><span className="ticker-context-dot" />{dateLabel}</div>
    </section>

    <div className="tv-content-area" ref={contentAreaRef}>
      {!loaded ? <div className="loading-state"><span className="loading-orbit" />Preparando painel local…</div> : <>
        {loadError && <div className="load-error-banner" role="alert">Não foi possível carregar os dados locais: {loadError}</div>}
        <div className="looker-frame-stack" aria-label="Relatórios Looker Studio pré-carregados">
          {validFrameUrls.map((url, index) => url ? <iframe key={`${index}-${frameVersions[index]}`} className={`looker-frame ${screen === index ? "active" : ""}`} src={url} title={SCREENS[index].title} allow="fullscreen" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" /> : null)}
        </div>
        {!validFrameUrls[screen] && <DashboardScreen index={screen} model={model} onManual={pauseForActivity} />}
      </>}
    </div>

    <footer className="tv-footer">
      <div className="footer-left"><span className="footer-indicator" />DADOS LOCAIS <span className="footer-separator">/</span> {model.latestDataMonth ? `ÚLTIMO MÊS COM DADOS: ${model.latestDataMonth}` : "AGUARDANDO ARQUIVOS"}{configuredFrames > 0 && <><span className="footer-separator">/</span><span>{configuredFrames} RELATÓRIO(S) LOOKER</span></>}</div>
      <nav className="screen-nav" aria-label="Navegação das telas">
        {SCREENS.map((item, index) => <button key={item.code} type="button" className={`screen-nav-dot ${screen === index ? "active" : ""}`} onClick={() => goTo(index)} aria-label={`Abrir tela ${index + 1}: ${item.title}`} title={item.title}><span>{item.code}</span></button>)}
      </nav>
      <div className="footer-controls">
        <button type="button" className="footer-control" onClick={() => goTo(screen - 1)} aria-label="Tela anterior"><ArrowLeft size={16} /></button>
        {paused ? <button type="button" className="footer-control resume-control" onClick={resumeRotation}><CirclePlay size={16} /><span>Retomar</span></button> : <span className="rotation-label"><CirclePause size={14} /> Rotação {settings.rotationSeconds}s</span>}
        <button type="button" className="footer-control" onClick={() => goTo(screen + 1)} aria-label="Próxima tela"><ArrowRight size={16} /></button>
        <button type="button" className="footer-control fullscreen-control" onClick={() => void toggleFullscreen()} aria-label="Alternar tela cheia"><Maximize size={15} /></button>
      </div>
    </footer>

    {paused && <div className="manual-toast"><span className="manual-pulse" /><div><strong>Modo manual</strong><span>Retomando após inatividade</span></div><button type="button" onClick={resumeRotation}><CirclePlay size={15} /> Retomar agora</button></div>}
    {loaded && !model.hasSales && !paused && <Link href="/configuracoes" className="import-shortcut"><FileSpreadsheet size={15} />Importar planilhas</Link>}
    {configuredFrames > 0 && <div className="frame-state" aria-hidden="true">{configuredFrames} relatório(s) incorporado(s) configurado(s)</div>}
  </main>;
}
