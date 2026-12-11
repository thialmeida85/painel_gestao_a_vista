import { BarChart3, ChevronRight, CircleDollarSign, Clock3, LayoutDashboard, ListOrdered, MapPinned, Moon, Settings2, Sun } from "lucide-react";
import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { formatUpdate } from "@/lib/commercial";

const nav = [
  { href: "/", label: "Visão executiva", icon: LayoutDashboard },
  { href: "/ranking", label: "Vendedores", icon: ListOrdered },
  { href: "/historico", label: "12 meses + share", icon: BarChart3 },
];

export default function CommercialFrame({ children, eyebrow, title }: { children: ReactNode; eyebrow: string; title: string }) {
  const [location] = useLocation();
  const [updatedAt, setUpdatedAt] = useState("2026-12-11T10:45:00.000Z");
  const [rotating, setRotating] = useState(false);
  const [theme, setTheme] = useState<"dark" | "light">(() => {
    if (typeof window === "undefined") return "dark";
    return window.localStorage.getItem("painelgestao:theme") === "light" ? "light" : "dark";
  });
  useEffect(() => { const timer = window.setInterval(() => setUpdatedAt(new Date().toISOString()), 15000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { const timer = window.setInterval(() => setRotating(true), 30000); return () => window.clearInterval(timer); }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("painelgestao:theme", theme);
  }, [theme]);
  const toggleTheme = () => setTheme((current) => current === "dark" ? "light" : "dark");
  return <main className="commercial-shell"><header className="commercial-header"><Link href="/" className="commercial-brand"><img className="brand-logo" src={theme === "dark" ? "/assets/logo-abr-azul.png" : "/assets/logo-abr-laranja.png"} alt="Grupo ABR" /><span><strong>GRUPO ABR <i>COMERCIAL</i></strong><small>seu parceiro de aço · sala de comando</small></span></Link><nav className="screen-nav" aria-label="Telas do painel">{nav.map((item) => { const Icon = item.icon; return <Link key={item.href} href={item.href} className={location === item.href ? "screen-nav__item is-active" : "screen-nav__item"}><Icon size={14} />{item.label}</Link>; })}</nav><div className="commercial-status"><span className="connection-dot" /> <span>ao vivo</span><span className="connection-divider" /><Clock3 size={13} /><span>{formatUpdate(updatedAt)}</span><button type="button" className="theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? "Ativar modo claro" : "Ativar modo escuro"}>{theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}</button><Link href="/admin" className="settings-link"><Settings2 size={14} /></Link></div></header><section className="commercial-heading"><div><p className="section-kicker">{eyebrow} <span>•</span> {rotating ? "sincronizado agora" : "acumulado 2026"}</p><h1>{title}</h1></div><div className="heading-source"><CircleDollarSign size={15} /><span>Varejo + Atacado</span><ChevronRight size={14} /></div></section>{children}<footer className="commercial-footer"><span><MapPinned size={12} /> Regiões e cidades conforme base comercial</span><span>Atualização automática · 15 min</span><span className="footer-admin-link"><Link href="/admin">Importar dados</Link></span></footer></main>;
}
