import { BarChart3, ChevronRight, CircleDollarSign, Clock3, LayoutDashboard, ListOrdered, MapPinned, Maximize2, Minimize2, Moon, Settings2, Sun } from "lucide-react";
import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { formatUpdate } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";

const nav = [
  { href: "/", label: "Visão executiva", icon: LayoutDashboard },
  { href: "/ranking", label: "Vendedores", icon: ListOrdered },
  { href: "/historico", label: "12 meses + share", icon: BarChart3 },
];

export const tvSchedule = [
  { href: "/", label: "Visão executiva", duration: 18 },
  { href: "/ranking", label: "Atacado · vendedores internos", duration: 14 },
  { href: "/ranking/varejo", label: "Varejo · ranking completo", duration: 14 },
  { href: "/ranking/representantes", label: "Representantes · página 1", duration: 14 },
  { href: "/historico", label: "Histórico mensal", duration: 18 },
  { href: "/historico/share", label: "Market share", duration: 16 },
];

export const tvSettingsKey = "painelgestao:tv-durations";

export function readTvSchedule(representativeCount = 8) {
  const representativePages = Math.max(1, Math.ceil(representativeCount / 8));
  const representativeSlides = Array.from({ length: representativePages }, (_, index) => ({ href: index === 0 ? "/ranking/representantes" : `/ranking/representantes/${index + 1}`, label: `Representantes · página ${index + 1}`, duration: 14 }));
  const defaults = [tvSchedule[0], tvSchedule[1], tvSchedule[2], ...representativeSlides, tvSchedule[4], tvSchedule[5]];
  if (typeof window === "undefined") return defaults;
  try {
    const stored = JSON.parse(window.localStorage.getItem(tvSettingsKey) || "{}");
    return defaults.map((slide) => ({ ...slide, duration: Number.isFinite(Number(stored[slide.href])) ? Math.min(120, Math.max(5, Number(stored[slide.href]))) : slide.duration }));
  } catch {
    return defaults;
  }
}

export default function CommercialFrame({ children, eyebrow, title }: { children: ReactNode; eyebrow: string; title: string }) {
  const [location, setLocation] = useLocation();
  const { snapshot, source } = useCommercialData();
  const representativeCount = snapshot.sellers.filter(seller => seller.channel === "Atacado" && seller.sellerType === "Representante").length;
  const [schedule, setSchedule] = useState(() => readTvSchedule(representativeCount));
  const [updatedAt, setUpdatedAt] = useState("");
  const [rotating, setRotating] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return window.localStorage.getItem("painelgestao:theme") === "light" ? "light" : "dark";
  });
  const currentIndex = Math.max(0, schedule.findIndex((slide) => slide.href === location));
  const currentSlide = schedule[currentIndex] ?? schedule[0];
  const [remaining, setRemaining] = useState(currentSlide.duration);

  useEffect(() => { setUpdatedAt(snapshot.updatedAt || ""); }, [snapshot.updatedAt]);
  useEffect(() => { const timer = window.setInterval(() => setRotating(true), 30000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    const refresh = () => setSchedule(readTvSchedule(representativeCount));
    window.addEventListener("storage", refresh);
    window.addEventListener("painelgestao:tv-settings", refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener("painelgestao:tv-settings", refresh); };
  }, [representativeCount]);
  useEffect(() => { document.documentElement.dataset.theme = theme; window.localStorage.setItem("painelgestao:theme", theme); }, [theme]);
  useEffect(() => {
    setRemaining(currentSlide.duration);
    const timer = window.setInterval(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [currentSlide.duration, location]);
  useEffect(() => {
    if (remaining > 0) return;
    const next = schedule[(currentIndex + 1) % schedule.length];
    setLocation(next.href);
  }, [remaining, currentIndex, schedule, setLocation]);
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
  const progress = ((currentSlide.duration - remaining) / currentSlide.duration) * 100;

  return <main className="commercial-shell"><div className="tv-progress-bar" aria-label={`Tela ${currentIndex + 1} de ${schedule.length}`}><div className="tv-progress-meta"><span><strong>TV AO VIVO</strong> · {currentSlide.label}</span><span>{currentIndex + 1}/{schedule.length} · próxima em {remaining}s</span></div><div className="tv-progress-track"><i style={{ width: `${progress}%` }} /></div></div><header className="commercial-header"><Link href="/" className="commercial-brand"><img className="brand-logo" src={theme === "dark" ? "/assets/logo-abr-azul.png" : "/assets/logo-abr-laranja.png"} alt="Grupo ABR" /><span><strong>GRUPO ABR <i>COMERCIAL</i></strong><small>seu parceiro de aço · sala de comando</small></span></Link><nav className="screen-nav" aria-label="Telas do painel">{nav.map((item) => { const Icon = item.icon; return <Link key={item.href} href={item.href} className={location === item.href ? "screen-nav__item is-active" : "screen-nav__item"}><Icon size={14} />{item.label}</Link>; })}</nav>  <div className="commercial-status"><span className="connection-dot" /> <span>{source === "neon" ? "ao vivo" : source === "demo" ? "dados demonstrativos" : "sem dados"}</span><span className="connection-divider" /><Clock3 size={13} /><span>{updatedAt ? formatUpdate(updatedAt) : "—"}</span><button type="button" className="tv-next" onClick={nextSlide} aria-label="Próxima tela">{currentIndex + 1}/{schedule.length}</button><button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? "Ativar modo claro" : "Ativar modo escuro"}>{theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}</button><button type="button" className="fullscreen-toggle" onClick={toggleFullscreen} aria-label={fullscreen ? "Sair da tela cheia" : "Entrar em tela cheia"}>{fullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button><Link href="/admin" className="settings-link"><Settings2 size={14} /></Link></div></header><section className="commercial-heading"><div><p className="section-kicker">{eyebrow} <span>•</span> {rotating ? "sincronizado agora" : snapshot.period || "aguardando base"}</p><h1>{title}</h1></div><div className="heading-source"><CircleDollarSign size={15} /><span>Varejo + Atacado</span><ChevronRight size={14} /></div></section>{children}<footer className="commercial-footer"><span><MapPinned size={12} /> Regiões e cidades conforme base comercial</span><span>Alternância automática · {currentSlide.duration}s nesta tela</span><span className="footer-admin-link"><Link href="/admin">Importar dados</Link></span></footer></main>;
}
