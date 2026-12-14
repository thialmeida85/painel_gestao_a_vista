import { BarChart3, ChevronRight, CircleDollarSign, Clock3, LayoutDashboard, ListOrdered, MapPinned, Maximize2, Minimize2, Moon, Pause, Play, Settings2, Sun } from "lucide-react";
import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "wouter";
import { formatUpdate } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";

const nav = [
  { href: "/", label: "Visão executiva", icon: LayoutDashboard },
  { href: "/ranking", label: "Vendedores", icon: ListOrdered },
  { href: "/historico", label: "12 meses + share", icon: BarChart3 },
];

export {
  buildTvSchedule,
  isKnownTvHref,
  normalizeDuration,
  normalizeSpeed,
  normalizeTvSettings,
  readLocalTvSettings,
  readTvSchedule,
  tvPausedKey,
  tvSchedule,
  tvSettingsEvent,
  tvSettingsKey,
  tvSpeedKey,
  tvStageHeight,
  tvStageWidth,
} from "@/lib/tvSettings";
export type { TvCounts, TvSettings } from "@/lib/tvSettings";

import {
  normalizeTvSettings as normalizeTvSettingsImpl,
  readLocalTvSettings as readLocalTvSettingsImpl,
  readTvSchedule as readTvScheduleImpl,
  tvSettingsEvent as tvSettingsEventConst,
  tvSettingsKey as tvSettingsKeyConst,
  tvStageHeight as tvStageHeightConst,
  tvStageWidth as tvStageWidthConst,
  type TvSettings as TvSettingsType,
} from "@/lib/tvSettings";

function resolveSlideIndex(schedule: Array<{ href: string }>, location: string) {
  const direct = schedule.findIndex((slide) => slide.href === location);
  if (direct >= 0) return direct;
  const normalized = location.replace(/\/$/, "") || "/";
  return Math.max(0, schedule.findIndex((slide) => slide.href === normalized));
}

export default function CommercialFrame({ children, eyebrow, title }: { children: ReactNode; eyebrow: string; title: string }) {
  const [location, setLocation] = useLocation();
  const { snapshot, source } = useCommercialData();
  const counts = {
    internal: snapshot.sellers.filter((seller) => seller.channel === "Atacado" && seller.sellerType === "Interno").length,
    retail: snapshot.sellers.filter((seller) => seller.channel === "Varejo").length,
    representatives: snapshot.sellers.filter((seller) => seller.channel === "Atacado" && seller.sellerType === "Representante").length,
    regions: snapshot.regions.length,
  };
  const [settings, setSettings] = useState<TvSettingsType>(() => readLocalTvSettingsImpl(counts));
  const [scale, setScale] = useState(1);
  const [updatedAt, setUpdatedAt] = useState("");
  const [rotating, setRotating] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return window.localStorage.getItem("painelgestao:theme") === "light" ? "light" : "dark";
  });
  const schedule = readTvScheduleImpl(counts, settings);
  const currentIndex = resolveSlideIndex(schedule, location);
  const currentSlide = schedule[currentIndex] ?? schedule[0];
  const isPaused = settings.pausedSlides.includes(currentSlide.href);
  const effectiveDuration = Math.max(1, Math.round(currentSlide.duration / settings.speed));
  const [remaining, setRemaining] = useState(effectiveDuration);
  const remainingRef = useRef(effectiveDuration);

  useEffect(() => { setUpdatedAt(snapshot.updatedAt || ""); }, [snapshot.updatedAt]);
  useEffect(() => {
    const activate = () => setRotating(true);
    const timer = window.setInterval(activate, 30000);
    const pointer = () => activate();
    window.addEventListener("pointerdown", pointer, { once: true });
    window.addEventListener("keydown", pointer, { once: true });
    return () => { window.clearInterval(timer); window.removeEventListener("pointerdown", pointer); window.removeEventListener("keydown", pointer); };
  }, []);
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/tv-settings", { cache: "no-store" });
        if (!response.ok) return;
        const remote = (await response.json()) as { settings?: TvSettingsType | null };
        if (!remote.settings) return;
        const normalized = normalizeTvSettingsImpl(remote.settings, counts);
        if (!active) return;
        setSettings(normalized);
        window.localStorage.setItem(tvSettingsKeyConst, JSON.stringify(normalized));
      } catch { /* mantém o fallback local */ }
    };
    void load();
    const timer = window.setInterval(load, 15000);
    const refresh = () => setSettings(readLocalTvSettingsImpl(counts));
    window.addEventListener("storage", refresh);
    window.addEventListener(tvSettingsEventConst, refresh);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener("storage", refresh); window.removeEventListener(tvSettingsEventConst, refresh); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [counts.internal, counts.retail, counts.representatives, counts.regions]);
  useEffect(() => { document.documentElement.dataset.theme = theme; window.localStorage.setItem("painelgestao:theme", theme); }, [theme]);

  useEffect(() => {
    const measure = () => {
      const width = window.innerWidth || tvStageWidthConst;
      const height = window.innerHeight || tvStageHeightConst;
      setScale(Math.min(width / tvStageWidthConst, height / tvStageHeightConst));
    };
    measure();
    const frame = window.requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    return () => { window.cancelAnimationFrame(frame); window.removeEventListener("resize", measure); window.removeEventListener("orientationchange", measure); };
  }, []);

  useEffect(() => {
    remainingRef.current = effectiveDuration;
    setRemaining(effectiveDuration);
  }, [location, currentSlide.href, effectiveDuration, isPaused, rotating]);

  useEffect(() => {
    if (!rotating || isPaused) return;
    const timer = window.setInterval(() => {
      remainingRef.current = Math.max(0, remainingRef.current - 1);
      setRemaining(remainingRef.current);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [rotating, isPaused, location, currentSlide.href, effectiveDuration]);

  useEffect(() => {
    if (!rotating || isPaused || remaining > 0) return;
    const next = schedule[(currentIndex + 1) % schedule.length];
    setLocation(next.href);
  }, [rotating, isPaused, remaining, currentIndex, schedule, setLocation]);
  useEffect(() => {
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  const toggleTheme = () => setTheme((current) => current === "dark" ? "light" : "dark");
  const toggleFullscreen = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  };
  const nextSlide = () => setLocation(schedule[(currentIndex + 1) % schedule.length].href);
  const progress = effectiveDuration > 0 ? ((effectiveDuration - remaining) / effectiveDuration) * 100 : 0;

  const persistSettings = async (next: TvSettingsType) => {
    const normalized = normalizeTvSettingsImpl(next, counts);
    setSettings(normalized);
    window.localStorage.setItem(tvSettingsKeyConst, JSON.stringify(normalized));
    window.dispatchEvent(new Event(tvSettingsEventConst));
    try {
      const response = await fetch("/api/tv-settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(normalized) });
      if (!response.ok) throw new Error("tv settings persistence failed");
    } catch { /* a TV continua usando o valor local atual nesta sessão */ }
  };

  const toggleCurrentPause = () => {
    const pausedSlides = isPaused ? settings.pausedSlides.filter((href) => href !== currentSlide.href) : [...settings.pausedSlides, currentSlide.href];
    void persistSettings({ ...settings, pausedSlides });
  };

  const stageStyle = {
    width: `${tvStageWidthConst}px`,
    height: `${tvStageHeightConst}px`,
    transform: `translate(-50%, -50%) scale(${scale})`,
  } as CSSProperties;

  return (
    <div className="tv-stage-viewport">
      <div className="tv-stage-scale" style={stageStyle}>
        <main className="commercial-shell">
          <div className="tv-progress-bar" aria-label={`Tela ${currentIndex + 1} de ${schedule.length}`}>
            <div className="tv-progress-meta">
              <span><strong>TV AO VIVO</strong> · {currentSlide.label}</span>
              <span>{currentIndex + 1}/{schedule.length} · {isPaused ? "pausada nesta tela" : rotating ? `próxima em ${remaining}s` : "aguardando sincronizar"}</span>
            </div>
            <div className="tv-progress-track"><i style={{ width: `${progress}%` }} /></div>
          </div>
          <header className="commercial-header">
            <Link href="/" className="commercial-brand">
              <img className="brand-logo" src={theme === "dark" ? "/assets/logo-abr-azul.png" : "/assets/logo-abr-laranja.png"} alt="Grupo ABR" />
              <span><strong>GRUPO ABR <i>COMERCIAL</i></strong><small>seu parceiro de aço · sala de comando</small></span>
            </Link>
            <nav className="screen-nav" aria-label="Telas do painel">
              {nav.map((item) => { const Icon = item.icon; return <Link key={item.href} href={item.href} className={location === item.href ? "screen-nav__item is-active" : "screen-nav__item"}><Icon size={14} />{item.label}</Link>; })}
            </nav>
            <div className="commercial-status">
              <span className="connection-dot" />
              <span>{source === "neon" ? "ao vivo" : source === "demo" ? "dados demonstrativos" : "sem dados"}</span>
              <span className="connection-divider" />
              <Clock3 size={13} />
              <span>{updatedAt ? formatUpdate(updatedAt) : "—"}</span>
              <button type="button" className="tv-pause" onClick={toggleCurrentPause} aria-label={isPaused ? "Retomar rotação nesta tela" : "Pausar rotação nesta tela"}>{isPaused ? <Play size={14} /> : <Pause size={14} />}</button>
              <button type="button" className="tv-next" onClick={nextSlide} aria-label="Próxima tela">{currentIndex + 1}/{schedule.length}</button>
              <button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? "Ativar modo claro" : "Ativar modo escuro"}>{theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}</button>
              <button type="button" className="fullscreen-toggle" onClick={toggleFullscreen} aria-label={fullscreen ? "Sair da tela cheia" : "Entrar em tela cheia"}>{fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button>
              <Link href="/admin" className="settings-link"><Settings2 size={14} /></Link>
            </div>
          </header>
          <section className="commercial-heading">
            <div><p className="section-kicker">{eyebrow} <span>•</span> {rotating ? "sincronizado agora" : snapshot.period || "aguardando base"}</p><h1>{title}</h1></div>
            <div className="heading-source"><CircleDollarSign size={15} /><span>Varejo + Atacado</span><ChevronRight size={14} /></div>
          </section>
          {children}
          <footer className="commercial-footer">
            <span><MapPinned size={12} /> Regiões e cidades conforme base comercial</span>
            <span>Alternância automática · {effectiveDuration}s nesta tela{isPaused ? " · pausada" : ""}</span>
            <span className="footer-admin-link"><Link href="/admin">Importar dados</Link></span>
          </footer>
        </main>
      </div>
    </div>
  );
}
