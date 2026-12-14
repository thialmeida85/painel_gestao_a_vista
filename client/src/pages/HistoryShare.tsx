import { MapPinned, Percent, Route, TrendingUp } from "lucide-react";
import CommercialFrame from "@/components/CommercialFrame";
import { compactMoney } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";

function displayShare(value: number) { return Number.isFinite(value) ? `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—"; }

const PAGE_SIZE = 8;
function currentPage() { const match = typeof window !== "undefined" ? window.location.pathname.match(/\/historico\/share\/?(\d+)?$/) : null; return Math.max(1, Number(match?.[1] || 1)); }

export default function HistoryShare() {
  const { snapshot, loading } = useCommercialData();
  const totalPotential = snapshot.regions.reduce((sum, region) => sum + Number(region.potential || 0), 0);
  const totalSales = snapshot.regions.reduce((sum, region) => sum + Number(region.sales || 0), 0);
  const share = totalPotential > 0 ? (totalSales / totalPotential) * 100 : NaN;
  const current = snapshot.monthly.reduce((sum, point) => sum + Number(point.value || 0), 0);
  const previous = snapshot.monthly.reduce((sum, point) => sum + Number(point.previousYear || 0), 0);
  const growth = previous > 0 ? ((current / previous) - 1) * 100 : NaN;
  const hasData = snapshot.regions.length > 0 && totalPotential > 0;
  const totalPages = Math.max(1, Math.ceil(snapshot.regions.length / PAGE_SIZE));
  const page = Math.min(currentPage(), totalPages);
  const regions = snapshot.regions.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return <CommercialFrame eyebrow={`Tela 3B · market share territorial · ${page}/${totalPages}`} title="Presença regional e market share">
    {!hasData && !loading && <div className="data-empty-state">Ainda não há dados municipais reais suficientes para calcular o market share.</div>}
    <section className="history-topline"><div><span className="eyebrow">Presença regional · 12 meses</span><strong>{hasData ? compactMoney(totalSales * 1000) : "—"}</strong><small>vendas consideradas no cálculo de presença</small></div><div className="history-kpi"><TrendingUp size={15} /><span>crescimento acumulado</span><strong>{displayShare(growth)}</strong></div><div className="history-kpi history-kpi--share"><Percent size={15} /><span>share sobre potencial</span><strong>{displayShare(share)}</strong></div></section>
    <section className="market-panel market-panel--tv-full"><div className="market-panel-heading"><div><span className="eyebrow">Potencial e presença</span><h2>Market share por região · página {page}/{totalPages}</h2><p>Potencial anual = população da cidade × consumo de aço per capita. Share = vendas dos últimos 12 meses ÷ potencial anual.</p></div><div className="market-formula"><Route size={14} /><span>base por região e cidade</span></div></div>{hasData ? <div className="market-grid"><div className="market-list">{regions.map(region => <div className="market-row" key={region.region}><div className="market-row__name"><MapPinned size={13} /><strong>{region.region}</strong><small>{region.cities} cidades</small></div><div className="market-bar"><i style={{ width: `${Math.min(100, Math.max(0, region.share * 4.8))}%` }} /></div><strong className="market-share">{displayShare(region.share)}</strong><span className="market-potential">{compactMoney(region.potential * 1000)}</span></div>)}</div><div className="share-donut"><div className="donut"><span>{displayShare(share)}<small>share total</small></span></div><div className="donut-caption"><i /> vendido nos últimos 12 meses <strong>{compactMoney(totalSales * 1000)}</strong><i className="donut-caption__empty" /> potencial ainda aberto <strong>{compactMoney(Math.max(0, totalPotential - totalSales) * 1000)}</strong></div></div></div> : <div className="data-empty-state">O gráfico regional será exibido após a carga da população, consumo per capita, cidades e vendas reais.</div>}</section>
  </CommercialFrame>;
}
