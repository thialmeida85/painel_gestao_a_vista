import { ArrowDownRight, ArrowUpRight, BarChart3, CheckCircle2, Target, TrendingUp } from "lucide-react";
import CommercialFrame from "@/components/CommercialFrame";
import { compactMoney, money, number, ChannelSummary } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";

function percent(value: number | null) { return value === null ? "não informado" : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`; }

function ChannelCard({ summary }: { summary: ChannelSummary }) {
  const wholesale = summary.channel === "Atacado";
  const delta = summary.previousYear === null ? null : summary.previousYear;
  return <article className={`channel-card ${wholesale ? "channel-card--wholesale" : "channel-card--retail"}`}>
    <div className="channel-card__header"><div><span className="channel-label">{summary.channel}</span><h2>Resultado do canal</h2></div><span className="channel-badge">{wholesale ? "B2B" : "B2C"}</span></div>
    <div className="channel-main-value"><span>Valor vendido</span><strong>{compactMoney(summary.value)}</strong><small>{number(summary.volume)} toneladas</small></div>
    <div className="channel-stat-grid"><div><span>Margem 1</span><strong>{percent(summary.margin1)}</strong></div><div><span>Margem 2</span><strong>{percent(summary.margin2)}</strong></div><div><span>Preço médio</span><strong>{money(summary.averagePrice)}</strong></div><div><span>Ticket médio</span><strong>{money(summary.ticket)}</strong></div></div>
    <div className="target-block"><div><span><Target size={13} /> Meta do período</span><strong>{percent(summary.targetPercent)}</strong></div><div className="commercial-progress"><i style={{ width: `${Math.min(100, Math.max(0, summary.targetPercent ?? 0))}%` }} /></div><small>{delta === null ? "comparação anual não informada" : <>{delta >= 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />} {Math.abs(delta).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% versus ano anterior</>}</small></div>
  </article>;
}

export default function Home() {
  const { snapshot, loading, source } = useCommercialData();
  const total = snapshot.summaries.reduce((sum, item) => sum + item.value, 0);
  const totalVolume = snapshot.summaries.reduce((sum, item) => sum + item.volume, 0);
  const priorValue = snapshot.summaries.reduce((sum, item) => sum + (item.previousYear !== null && item.previousYear > -100 ? item.value / (1 + item.previousYear / 100) : 0), 0);
  const annualDelta = priorValue > 0 ? ((total / priorValue) - 1) * 100 : 0;
  const annualMax = Math.max(total, priorValue, 1);
  const targets = snapshot.summaries.filter((item) => item.targetPercent !== null);
  const target = targets.length ? targets.reduce((sum, item) => sum + (item.targetPercent ?? 0) * item.value, 0) / targets.reduce((sum, item) => sum + item.value, 0) : null;
  const hasData = snapshot.summaries.length > 0 && total > 0;
  return <CommercialFrame eyebrow="Tela 1 · visão executiva" title="Performance comercial">
    {!hasData && !loading && <div className="data-empty-state">Nenhum snapshot comercial real está disponível. A TV não exibirá números demonstrativos.</div>}
    <section className="executive-topline"><div><span className="eyebrow">Consolidado da operação</span><strong>{hasData ? compactMoney(total) : "—"}</strong><span>{hasData ? `${number(totalVolume)} toneladas vendidas · ${snapshot.period}` : "Aguardando carga validada no Neon"}</span></div><div className="executive-kpi"><span><TrendingUp size={14} /> comparação anual</span><strong>{hasData ? `${annualDelta >= 0 ? "+" : ""}${annualDelta.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—"}</strong><small>calculado a partir do mesmo período</small></div><div className="executive-kpi executive-kpi--accent"><span><CheckCircle2 size={14} /> meta global</span><strong>{hasData ? percent(target) : "—"}</strong><small>ponderada pelo valor dos canais</small></div></section>
    <div className="channel-grid">{snapshot.summaries.map((summary) => <ChannelCard key={summary.channel} summary={summary} />)}</div>
    <section className="executive-lower"><div className="insight-panel"><div className="panel-title"><div><span className="eyebrow">Leitura rápida</span><h2>Meta por canal</h2></div><BarChart3 size={18} /></div>{snapshot.summaries.map((summary) => <div className="comparison-row" key={summary.channel}><div className="comparison-label"><span>{summary.channel}</span><small>Meta atingida</small></div><div className="comparison-bar"><i className={summary.channel === "Atacado" ? "comparison-bar__wholesale" : "comparison-bar__retail"} style={{ width: `${Math.min(100, Math.max(0, summary.targetPercent ?? 0))}%` }} /></div><strong>{percent(summary.targetPercent)}</strong></div>)}<p className="panel-note">Fonte: {source === "neon" ? "snapshot comercial persistido no Neon" : source === "demo" ? "dados demonstrativos — substituídos pela base real" : "aguardando fonte real"} · atualização {snapshot.updatedAt ? new Date(snapshot.updatedAt).toLocaleString("pt-BR") : "—"}.</p></div><div className="annual-panel"><span className="eyebrow">Comparação anual</span><div className="annual-number">{hasData && priorValue > 0 ? `${annualDelta >= 0 ? "+" : ""}${annualDelta.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}` : "—"}<span>{hasData && priorValue > 0 ? "%" : ""}</span></div><div className="annual-bars"><div><i style={{ height: `${(priorValue / annualMax) * 100}%` }} /><span>ano anterior</span></div><div><i style={{ height: `${(total / annualMax) * 100}%` }} /><span>período atual</span></div></div><span className="annual-caption">comparação derivada dos canais</span></div></section>
  </CommercialFrame>;
}
