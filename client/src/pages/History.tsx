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
  const maxColumn = Math.max(...snapshot.monthly.map(point => Number(point.value || 0)), 1);
  return <div className="history-chart"><div className="history-y-axis"><span>{maxColumn.toLocaleString("pt-BR")}</span><span>{Math.round(maxColumn * .75).toLocaleString("pt-BR")}</span><span>{Math.round(maxColumn * .5).toLocaleString("pt-BR")}</span><span>{Math.round(maxColumn * .25).toLocaleString("pt-BR")}</span><span>0</span></div><div className="history-grid">{snapshot.monthly.map(point => <div className="history-column" key={point.month}><div className="history-plot"><div className="history-line-layer" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none">{lines.map(line => linePoints(snapshot, line.key) ? <polyline key={line.key} points={linePoints(snapshot, line.key)} fill="none" stroke={line.color} strokeWidth={line.dashed ? "0.8" : "1.15"} strokeDasharray={line.dashed ? "3 2" : undefined} vectorEffect="non-scaling-stroke" /> : null)}</svg></div><div className="history-bar" style={{ height: `${(Number(point.value || 0) / maxColumn) * 100}%` }}><span>{Number(point.value || 0).toLocaleString("pt-BR")}</span></div></div><span className="history-month">{point.month}</span></div>)}</div><div className="history-legend">{lines.filter(line => linePoints(snapshot, line.key)).map(line => <span key={line.key}><i className="legend-line" style={{ borderColor: line.color, borderTopStyle: line.dashed ? "dashed" : "solid" }} />{line.label}</span>)}<span><i className="legend-bar" />Vendas mensais em colunas</span></div><div className="history-note history-note--scale"><CircleHelp size={13} />As linhas têm escala própria para permitir comparar valor, margens, preço e ticket no mesmo painel; os valores originais estão na base mensal.</div></div>;
}

export default function History() {
  const { snapshot, loading } = useCommercialData();
  const total = snapshot.monthly.reduce((sum, point) => sum + Number(point.value || 0), 0);
  const prior = snapshot.monthly.reduce((sum, point) => sum + Number(point.previousYear || 0), 0);
  const growth = prior > 0 ? ((total / prior) - 1) * 100 : 0;
  const hasData = snapshot.monthly.length > 0 && total > 0;
  return <CommercialFrame eyebrow="Tela 3A · histórico mensal" title="Evolução mensal de vendas">{!hasData && !loading && <div className="data-empty-state">Ainda não há série mensal real para exibir.</div>}<section className="history-topline"><div><span className="eyebrow">Performance mensal · {snapshot.monthly.length || 0} meses</span><strong>{hasData ? compactMoney(total) : "—"}</strong><small>colunas = vendas mensais · linhas = indicadores comparativos</small></div><div className="history-kpi"><TrendingUp size={15} /><span>crescimento acumulado</span><strong>{hasData ? `${growth >= 0 ? "+" : ""}${growth.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—"}</strong></div><div className="history-kpi history-kpi--share"><span>base comparativa</span><strong>{hasData ? `${snapshot.monthly.length} meses` : "—"}</strong></div></section><section className="history-panel history-panel--tv-full"><div className="history-panel-heading"><div><span className="eyebrow">Leitura mensal</span><h2>Vendas em colunas e crescimento em linhas conectadas</h2></div></div>{hasData ? <HistoryChart snapshot={snapshot} /> : <div className="data-empty-state">A série mensal será exibida após a primeira carga real validada.</div>}</section></CommercialFrame>;
}
