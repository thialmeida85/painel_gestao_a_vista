import { CircleHelp, TrendingUp } from "lucide-react";
import CommercialFrame from "@/components/CommercialFrame";
import { compactMoney, CommercialSnapshot } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";

const lines = [
  { key: "previousYear", label: "Valor vs. mesmo período do ano anterior", color: "#f9c74f", dashed: true },
  { key: "margin1", label: "Margem de contribuição 1", color: "#5eead4", dashed: false },
  { key: "margin2", label: "Margem de contribuição 2", color: "#a78bfa", dashed: false },
  { key: "averagePrice", label: "Preço médio", color: "#fb7185", dashed: false },
  { key: "ticket", label: "Ticket médio", color: "#8fb1c4", dashed: false },
] as const;
type LineKey = typeof lines[number]["key"];

function valueOf(point: CommercialSnapshot["monthly"][number], key: LineKey) {
  return point[key];
}
function scaleFor(snapshot: CommercialSnapshot, key: LineKey) {
  const values = snapshot.monthly.map(point => valueOf(point, key)).filter((value): value is number => value !== null);
  if (!values.length) return null;
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  return { min, max: max === min ? min + 1 : max };
}
function linePoints(snapshot: CommercialSnapshot, key: LineKey) {
  const scale = scaleFor(snapshot, key);
  if (!scale) return "";
  const last = Math.max(snapshot.monthly.length - 1, 1);
  return snapshot.monthly.map((point, index) => {
    const value = valueOf(point, key);
    if (value === null) return null;
    const ratio = (value - scale.min) / (scale.max - scale.min);
    return `${(index / last) * 100},${100 - Math.max(0, Math.min(1, ratio)) * 100}`;
  }).filter((point): point is string => point !== null).join(" ");
}
function HistoryChart({ snapshot }: { snapshot: CommercialSnapshot }) {
  const points = snapshot.monthly;
  const n = points.length;
  const maxColumn = Math.max(...points.map(point => Number(point.value || 0)), 1);
  const last = Math.max(n - 1, 1);
  const axisValue = (fraction: number) => {
    const v = maxColumn * fraction;
    if (v >= 1000000) return `R$ ${(v / 1000000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
    if (v >= 1000) return `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`;
    return v > 0 ? compactMoney(v) : "0";
  };
  const visibleLines = lines.filter(line => linePoints(snapshot, line.key));
  const linePath = (key: LineKey) => {
    const scale = scaleFor(snapshot, key);
    if (!scale) return "";
    return points.map((point, index) => {
      const value = valueOf(point, key);
      if (value === null) return null;
      const x = (index / last) * 100;
      const ratio = (value - scale.min) / (scale.max - scale.min);
      const y = 100 - Math.max(0, Math.min(1, ratio)) * 100;
      return `${index === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`;
    }).filter((segment): segment is string => segment !== null).join(" ");
  };
  return <div className="history-chart">
    <div className="history-y-axis" aria-hidden="true"><span>{axisValue(1)}</span><span>{axisValue(.75)}</span><span>{axisValue(.5)}</span><span>{axisValue(.25)}</span><span>0</span></div>
    <div className="history-plot-area">
      <div className="history-grid">{points.map(point => <div className="history-column" key={point.month}><div className="history-bar" style={{ height: `${(Number(point.value || 0) / maxColumn) * 100}%` }} /><span className="history-month">{point.month}</span></div>)}</div>
      <svg className="history-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {visibleLines.map(line => <path key={line.key} d={linePath(line.key)} fill="none" stroke={line.color} strokeWidth={line.dashed ? 1.6 : 2.2} strokeDasharray={line.dashed ? "4 3" : undefined} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
      </svg>
      {visibleLines.map(line => {
        const scale = scaleFor(snapshot, line.key);
        if (!scale) return null;
        return points.map((point, index) => {
          const value = valueOf(point, line.key);
          if (value === null) return null;
          const ratio = (value - scale.min) / (scale.max - scale.min);
          const left = (index / last) * 100;
          const top = 100 - Math.max(0, Math.min(1, ratio)) * 100;
          return <span key={`${line.key}-${index}`} className="history-dot" style={{ left: `${left}%`, top: `${top}%`, borderColor: line.color, background: line.color }} title={`${point.month} · ${line.label}: ${value.toLocaleString("pt-BR")}`} />;
        });
      })}
    </div>
    <div className="history-legend">{visibleLines.map(line => <span key={line.key}><i className="legend-line" style={{ borderColor: line.color, borderTopStyle: line.dashed ? "dashed" : "solid" }} />{line.label}</span>)}<span><i className="legend-bar" />Vendas mensais em colunas</span></div>
    <div className="history-note history-note--scale"><CircleHelp size={13} />As linhas têm escala própria para permitir comparar valor, margens, preço e ticket no mesmo painel; os valores originais estão na base mensal.</div>
  </div>;
}

export default function History() {
  const { snapshot, loading } = useCommercialData();
  const total = snapshot.monthly.reduce((sum, point) => sum + Number(point.value || 0), 0);
  const prior = snapshot.monthly.reduce((sum, point) => sum + Number(point.previousYear || 0), 0);
  const growth = prior > 0 ? ((total / prior) - 1) * 100 : 0;
  const hasData = snapshot.monthly.length > 0 && total > 0;
  return <CommercialFrame eyebrow="Tela 3A · histórico mensal" title="Evolução mensal de vendas">{!hasData && !loading && <div className="data-empty-state">Ainda não há série mensal real para exibir.</div>}<section className="history-topline"><div><span className="eyebrow">Performance mensal · {snapshot.monthly.length || 0} meses</span><strong>{hasData ? compactMoney(total) : "—"}</strong><small>colunas = vendas mensais · linhas = indicadores comparativos</small></div><div className="history-kpi"><TrendingUp size={15} /><span>crescimento acumulado</span><strong>{hasData ? `${growth >= 0 ? "+" : ""}${growth.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—"}</strong></div><div className="history-kpi history-kpi--share"><span>base comparativa</span><strong>{hasData ? `${snapshot.monthly.length} meses` : "—"}</strong></div></section><section className="history-panel history-panel--tv-full"><div className="history-panel-heading"><div><span className="eyebrow">Leitura mensal</span><h2>Vendas em colunas e crescimento em linhas conectadas</h2></div></div>{hasData ? <HistoryChart snapshot={snapshot} /> : <div className="data-empty-state">A série mensal será exibida após a primeira carga real validada.</div>}</section></CommercialFrame>;
}
