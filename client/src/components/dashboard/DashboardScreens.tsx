import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, BarChart3, CircleHelp, Factory, Gauge, Package, ShoppingCart, Users, Wallet } from "lucide-react";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { DashboardModel, InactiveClient } from "@/data/analytics";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const compactMoney = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 });
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const percent = (value: number | null) => value === null || !Number.isFinite(value) ? "—" : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const kValue = (value: number | null, formatter = money) => value === null || !Number.isFinite(value) ? "—" : formatter.format(value);
const channelKey = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const axisText = { fill: "#ffffff", fontSize: 11 };
const tooltipStyle = { background: "#1d2d69", border: "1px solid #52639a", borderRadius: 12, color: "#ffffff" };

function EmptyData({ label = "Sem dados para este indicador", compact = false }: { label?: string; compact?: boolean }) {
  return <div className={`empty-data ${compact ? "compact" : ""}`}><CircleHelp size={compact ? 15 : 18} /><span>{label}</span></div>;
}

function MetricCard({ title, value, detail, icon: Icon, tone = "blue", progress }: {
  title: string; value: string; detail: string; icon: typeof Wallet; tone?: string; progress?: number | null;
}) {
  const safeProgress = progress === null || progress === undefined ? null : Math.max(0, Math.min(100, progress));
  return <article className={`metric-card tone-${tone}`}>
    <div className="metric-top"><span>{title}</span><span className="metric-icon"><Icon size={17} /></span></div>
    <strong className="metric-value">{value}</strong>
    <div className="metric-foot"><span>{detail}</span>{progress !== undefined && progress !== null && <span className="metric-progress-label">{percent(progress)}</span>}</div>
    {safeProgress !== null && <div className="meter"><span style={{ width: `${safeProgress}%` }} /></div>}
  </article>;
}

function Panel({ title, kicker, children, className = "" }: { title: string; kicker?: string; children: React.ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><div className="panel-heading"><div>{kicker && <span className="panel-kicker">{kicker}</span>}<h2>{title}</h2></div>{children && <span className="panel-mark" />}</div>{children}</section>;
}

function ChannelCard({ title, revenue, weight, target, targetWeight }: {
  title: string; revenue: number; weight: number; target: number | null; targetWeight: number | null;
}) {
  const achievement = target && target > 0 ? revenue / target * 100 : null;
  const weightAchievement = targetWeight && targetWeight > 0 ? weight / targetWeight * 100 : null;
  return <div className="channel-card">
    <div className="channel-title"><span className="channel-dot" />{title}<span className="channel-label">REALIZADO</span></div>
    <div className="channel-values"><strong>{money.format(revenue)}</strong><span>{(weight / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} t</span></div>
    <div className="channel-progress-line"><span>Meta faturamento</span><strong>{target === null ? "Sem meta" : `${money.format(target)} · ${percent(achievement)}`}</strong></div>
    <div className="meter"><span className={achievement !== null && achievement >= 100 ? "good" : ""} style={{ width: `${Math.max(0, Math.min(100, achievement ?? 0))}%` }} /></div>
    <div className="channel-progress-line channel-sub"><span>Peso: {number.format(weight)} kg</span><span>{targetWeight === null ? "Meta não carregada" : `Meta ${number.format(targetWeight)} kg · ${percent(weightAchievement)}`}</span></div>
  </div>;
}

function ScreenSales({ model }: { model: DashboardModel }) {
  const retail = model.channelTotals.filter((item) => channelKey(item.channel).includes("varejo"));
  const wholesale = model.channelTotals.filter((item) => channelKey(item.channel).includes("atacado"));
  const retailTotal = retail.reduce((sum, item) => ({ revenue: sum.revenue + item.revenue, weight: sum.weight + item.weight, targetRevenue: sum.targetRevenue === null || item.targetRevenue === null ? null : sum.targetRevenue + item.targetRevenue, targetWeight: sum.targetWeight === null || item.targetWeight === null ? null : sum.targetWeight + item.targetWeight }), { revenue: 0, weight: 0, targetRevenue: 0 as number | null, targetWeight: 0 as number | null });
  const wholesaleTotal = wholesale.reduce((sum, item) => ({ revenue: sum.revenue + item.revenue, weight: sum.weight + item.weight, targetRevenue: sum.targetRevenue === null || item.targetRevenue === null ? null : sum.targetRevenue + item.targetRevenue, targetWeight: sum.targetWeight === null || item.targetWeight === null ? null : sum.targetWeight + item.targetWeight }), { revenue: 0, weight: 0, targetRevenue: 0 as number | null, targetWeight: 0 as number | null });
  return <div className="screen-content sales-screen">
    <div className="metric-grid four">
      <MetricCard title="Faturamento do mês" value={kValue(model.revenue, compactMoney)} detail={`${number.format(model.orderCount)} notas/pedidos`} icon={Wallet} tone="cyan" />
      <MetricCard title="Peso total" value={model.weight === null ? "—" : `${(model.weight / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} t`} detail={model.weight === null ? "Importe a coluna Peso" : `${number.format(model.weight)} kg realizados`} icon={Package} tone="green" progress={model.targetWeight !== null && model.weight !== null && model.targetWeight > 0 ? model.weight / model.targetWeight * 100 : undefined} />
      <MetricCard title="Margem contribuição" value={percent(model.contributionPct)} detail={model.contributionPct === null ? "Sem coluna de margem importada" : "Soma da margem ÷ soma do faturamento"} icon={BarChart3} tone="amber" />
      <MetricCard title="Positivação" value={percent(model.positivityPct)} detail={model.activePortfolio === null ? `${number.format(model.positiveCustomers)} clientes com compra · carteira não importada` : `${number.format(model.positiveCustomers)} de ${number.format(model.activePortfolio)} clientes`} icon={Users} tone="blue" progress={model.positivityPct} />
    </div>

    {!model.hasSales && <div className="empty-banner"><FilePrompt /> <div><strong>Importe a planilha de pedidos para preencher o painel.</strong><span>As métricas serão calculadas a partir das linhas carregadas neste dispositivo.</span></div></div>}

    <Panel title="Resultado por canal" kicker="REALIZADO × META" className="channel-panel">
      {model.hasSales ? <div className="channel-grid">
        <ChannelCard title="Varejo" revenue={retailTotal.revenue} weight={retailTotal.weight} target={retailTotal.targetRevenue} targetWeight={retailTotal.targetWeight} />
        <ChannelCard title="Atacado" revenue={wholesaleTotal.revenue} weight={wholesaleTotal.weight} target={wholesaleTotal.targetRevenue} targetWeight={wholesaleTotal.targetWeight} />
      </div> : <EmptyData label="Importe pedidos para ver Varejo e Atacado." />}
    </Panel>

    <div className="sales-bottom-grid">
      <Panel title="Cotações e pedidos" kicker="CONVERSÃO">
        {model.quotes.hasQuotes ? <div className="conversion-content">
          <div className="conversion-hero"><strong>{percent(model.quotes.conversionPct)}</strong><span>conversão {model.quotes.basis}</span></div>
          <div className="conversion-stats"><div><span>Cotações únicas</span><strong>{number.format(model.quotes.count ?? 0)}</strong></div><div><span>Convertidas</span><strong className="text-good">{number.format(model.quotes.converted ?? 0)}</strong></div><div><span>Em aberto</span><strong>{number.format(model.quotes.openCount ?? 0)}</strong></div><div><span>Valor em aberto</span><strong>{kValue(model.quotes.openValue)}</strong></div></div>
        </div> : <EmptyData label="Importe uma planilha de cotações para calcular conversão." />}
      </Panel>
      <Panel title="Resumo de faturamento" kicker="POR CANAL">
        {model.channelTotals.length ? <div className="channel-list">{model.channelTotals.slice(0, 5).map((item) => <div className="channel-list-row" key={item.channel}><span>{item.channel}</span><div className="mini-meter"><span style={{ width: `${Math.max(4, item.revenue / Math.max(1, model.revenue ?? 0) * 100)}%` }} /></div><strong>{compactMoney.format(item.revenue)}</strong></div>)}</div> : <EmptyData compact label="Sem vendas importadas." />}
      </Panel>
    </div>
  </div>;
}

function FilePrompt() {
  return <div className="file-prompt-icon"><ShoppingCart size={20} /></div>;
}

function ScreenService({ model }: { model: DashboardModel }) {
  const npsTone = model.nps.score === null ? "neutral" : model.nps.score >= 75 ? "good" : model.nps.score >= 50 ? "warn" : "bad";
  const npsAngle = model.nps.score === null ? 0 : Math.max(0, Math.min(100, (model.nps.score + 100) / 2));
  const distribution = [
    { name: "Promotores", value: model.nps.promoters, color: "#4dd59a" },
    { name: "Neutros", value: model.nps.neutrals, color: "#f2b84b" },
    { name: "Detratores", value: model.nps.detractors, color: "#ff6675" },
  ];
  return <div className="screen-content service-screen">
    <Panel title="Visitas da equipe" kicker="ACOMPANHAMENTO" className="visits-panel">
      {model.visits.count !== null ? <div className="visits-layout"><div className="visit-big"><span>Visitas realizadas</span><strong>{number.format(model.visits.count)}</strong><div>{model.visits.target === null ? "Meta não importada" : `${number.format(model.visits.target)} meta · ${percent(model.visits.target ? model.visits.count / model.visits.target * 100 : null)}`}</div></div><div className="region-bars">{model.visits.byRegion.length ? model.visits.byRegion.slice(0, 6).map((item) => <div className="region-row" key={item.region}><span>{item.region}</span><div className="mini-meter"><span style={{ width: `${Math.max(8, item.count / Math.max(1, model.visits.byRegion[0]?.count ?? 1) * 100)}%` }} /></div><strong>{number.format(item.count)}</strong></div>) : <EmptyData compact label="Sem visitas por região." />}</div></div> : <EmptyData label="Importe uma planilha de visitas para calcular este painel." />}
    </Panel>
    <Panel title="NPS do cliente" kicker="EXPERIÊNCIA" className="nps-panel">
      {model.nps.score !== null ? <div className="nps-layout"><div className={`nps-gauge ${npsTone}`} style={{ "--nps-angle": `${npsAngle * 1.8}deg` } as React.CSSProperties}><div className="nps-gauge-inner"><Gauge size={20} /><strong>{Math.round(model.nps.score)}</strong><span>NPS</span></div></div><div className="nps-detail"><div className="nps-threshold"><span className={`status-dot ${npsTone}`} />{model.nps.score >= 75 ? "Excelente" : model.nps.score >= 50 ? "Atenção" : "Abaixo do esperado"}<span className="muted">· {number.format(model.nps.total)} avaliações</span></div><div className="nps-breakdown"><ResponsiveContainer width="100%" height={120}><BarChart data={distribution} layout="vertical" margin={{ left: 0, right: 14, top: 0, bottom: 0 }}><XAxis type="number" hide /><YAxis type="category" dataKey="name" width={88} tick={axisText} axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} /><Bar dataKey="value" radius={[0, 6, 6, 0]}>{distribution.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Bar></BarChart></ResponsiveContainer></div></div><div className="nps-regions">{model.nps.byRegion.slice(0, 5).map((item) => <div className="nps-region-row" key={item.region}><span>{item.region}</span><strong>{Math.round(item.score)}</strong><small>{number.format(item.total)} avaliações</small></div>)}</div></div> : <EmptyData label="Importe avaliações com notas de 0 a 10 para calcular o NPS." />}
    </Panel>
  </div>;
}

function ScreenRankings({ model }: { model: DashboardModel }) {
  const [sortBy, setSortBy] = useState<"revenue" | "attainment">("revenue");
  const groups = [
    { title: "Varejo", match: "varejo" },
    { title: "Atacado", match: "atacado" },
    { title: "Representantes", match: "represent" },
    { title: "Outros canais", match: "other" },
  ];
  return <div className="screen-content ranking-screen">
    <div className="ranking-sort-toolbar"><label htmlFor="ranking-sort">Ordenar por</label><select id="ranking-sort" value={sortBy} onChange={(event) => setSortBy(event.target.value as "revenue" | "attainment")}><option value="revenue">Faturamento</option><option value="attainment">% da meta</option></select></div>
    {groups.map((group) => {
      const items = model.rankings.filter((row) => {
        const channel = channelKey(row.channel);
        if (group.match === "other") return !channel.includes("varejo") && !channel.includes("atacado") && !channel.includes("represent");
        return channel.includes(group.match);
      }).sort((a, b) => sortBy === "revenue" ? b.revenue - a.revenue : (b.targetRevenue ? b.revenue / b.targetRevenue : -1) - (a.targetRevenue ? a.revenue / a.targetRevenue : -1));
      return <Panel key={group.title} title={group.title} kicker={`${items.length} VENDEDORES`} className="ranking-panel">
        {items.length ? <div className="ranking-table-wrap"><table className="ranking-table"><thead><tr><th>Vendedor</th><th>Rota / região</th><th>Faturamento</th><th>Peso</th><th>% meta</th><th>Margem</th></tr></thead><tbody>{items.slice(0, 8).map((item, index) => <tr key={`${item.seller}-${item.region}-${item.channel}`}><td><span className="rank-number">{String(index + 1).padStart(2, "0")}</span>{item.seller}</td><td>{item.region}</td><td className="numeric">{compactMoney.format(item.revenue)}</td><td className="numeric">{(item.weight / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} t</td><td>{item.targetRevenue ? <span className={item.revenue / item.targetRevenue >= 1 ? "text-good" : "text-warn"}>{percent(item.revenue / item.targetRevenue * 100)}</span> : <span className="muted">Sem meta</span>}</td><td>{percent(item.marginPct)}</td></tr>)}</tbody></table></div> : <EmptyData compact label={model.hasSales ? "Sem vendas para este canal." : "Importe pedidos para gerar rankings."} />}
      </Panel>;
    })}
  </div>;
}

function TrendPanel({ title, currentKey, previousKey, suffix = "", moneyValue = false, data }: {
  title: string; currentKey: keyof DashboardModel["monthly"][number]; previousKey: keyof DashboardModel["monthly"][number]; suffix?: string; moneyValue?: boolean; data: DashboardModel["monthly"];
}) {
  const anyData = data.some((point) => typeof point[currentKey] === "number" || typeof point[previousKey] === "number");
  if (!anyData) return <Panel title={title} kicker="12 MESES × ANO ANTERIOR"><EmptyData compact label="Sem série histórica suficiente." /></Panel>;
  const formatter = (value: number) => moneyValue ? compactMoney.format(value) : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}${suffix}`;
  return <Panel title={title} kicker="12 MESES × ANO ANTERIOR"><div className="trend-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 6, right: 10, left: -14, bottom: 0 }}><CartesianGrid stroke="#213148" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="label" tick={axisText} axisLine={false} tickLine={false} interval={2} /><YAxis tick={axisText} axisLine={false} tickLine={false} tickFormatter={(value) => formatter(Number(value))} width={54} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => formatter(Number(value))} labelStyle={{ color: "#ffffff" }} /><Line type="monotone" dataKey={String(currentKey)} name="Atual" stroke="#f18008" strokeWidth={2.5} dot={false} connectNulls /><Line type="monotone" dataKey={String(previousKey)} name="Ano anterior" stroke="#71819a" strokeWidth={2} strokeDasharray="5 5" dot={false} connectNulls /></LineChart></ResponsiveContainer></div></Panel>;
}

function ScreenTrends({ model }: { model: DashboardModel }) {
  const dailyHasData = model.daily.some((item) => item.revenue > 0);
  return <div className="screen-content trends-screen">
    <Panel title="Ritmo de faturamento do mês" kicker="ACUMULADO DIÁRIO" className="daily-panel">
      {dailyHasData ? <div className="daily-chart"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={model.daily} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}><CartesianGrid stroke="#213148" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="day" tick={axisText} axisLine={false} tickLine={false} interval={Math.max(0, Math.floor(model.daily.length / 15))} /><YAxis tick={axisText} axisLine={false} tickLine={false} tickFormatter={(value) => compactMoney.format(Number(value))} width={68} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => compactMoney.format(Number(value))} labelFormatter={(label) => `Dia ${label}`} /><Area type="monotone" dataKey="cumulative" name="Faturamento acumulado" fill="#f18008" fillOpacity={0.12} stroke="#f18008" strokeWidth={2.5} /><Line type="monotone" dataKey="target" name="Meta linear" stroke="#f18008" strokeDasharray="6 4" dot={false} connectNulls /></ComposedChart></ResponsiveContainer></div> : <EmptyData label="Importe o histórico de vendas para ver a evolução diária." />}
    </Panel>
    <div className="trend-grid">
      <TrendPanel title="Faturamento" currentKey="revenue" previousKey="previousRevenue" data={model.monthly} moneyValue />
      <TrendPanel title="Peso / volume" currentKey="weight" previousKey="previousWeight" data={model.monthly} suffix=" kg" />
      <TrendPanel title="Margem de contribuição" currentKey="contributionPct" previousKey="previousContributionPct" data={model.monthly} suffix="%" />
      <TrendPanel title="Margem II" currentKey="margin2Pct" previousKey="previousMargin2Pct" data={model.monthly} suffix="%" />
    </div>
  </div>;
}

function ScreenInactive({ model, onManual }: { model: DashboardModel; onManual: () => void }) {
  const [selectedBand, setSelectedBand] = useState<string | null>(null);
  const bandRows = useMemo(() => selectedBand ? model.inactiveClients.filter((client) => client.band === selectedBand).sort((a, b) => (b.days ?? -1) - (a.days ?? -1)) : [], [model.inactiveClients, selectedBand]);
  return <div className="screen-content inactive-screen">
    <div className="inactive-cards">{model.inactivity.filter((item) => item.band !== "Sem venda").map((item, index) => <button type="button" className={`inactive-card band-${index} ${selectedBand === item.band ? "selected" : ""}`} onClick={() => { onManual(); setSelectedBand((current) => current === item.band ? null : item.band); }} key={item.band}>
      <span className="inactive-card-top"><span>{item.band}</span><Users size={16} /></span><strong>{number.format(item.count)}</strong><small>clientes na faixa</small><div className="inactive-potential">{item.potential === null ? "Potencial não importado" : money.format(item.potential)}</div>
    </button>)}</div>
    <div className="inactive-bottom-grid">
      <Panel title={selectedBand ? `Clientes · ${selectedBand}` : "Clientes inativos"} kicker={selectedBand ? "LISTA MANUAL" : "CARTEIRA"} className="inactive-list-panel">
        {model.inactiveClients.length ? <>{selectedBand && bandRows.length ? <div className="inactive-table-wrap"><table className="ranking-table"><thead><tr><th>Cliente</th><th>Vendedor</th><th>Região</th><th>Inatividade</th></tr></thead><tbody>{bandRows.slice(0, 10).map((client) => <tr key={client.id}><td>{client.name}</td><td>{client.seller}</td><td>{client.region}</td><td>{client.days === null ? "Sem venda" : `${number.format(client.days)} dias`}</td></tr>)}</tbody></table><small className="list-note">Exibindo até 10 registros. Contatos não são armazenados.</small></div> : <div className="inactive-list-summary"><Users size={19} /><div><strong>{number.format(model.inactiveClients.length)} registros de clientes</strong><span>Clique em uma faixa para abrir a lista durante o modo manual.</span></div></div>}</> : <EmptyData label="Importe a planilha de clientes inativos." />}
      </Panel>
      <Panel title="Reativação no mês" kicker="RECUPERAÇÃO">
        {model.reactivated.count !== null ? <div className="reactivation-summary"><div className="reactivation-number"><strong>{number.format(model.reactivated.count)}</strong><span>clientes reativados</span></div><div className="reactivation-value"><span>Faturamento recuperado</span><strong>{kValue(model.reactivated.recoveredRevenue)}</strong></div>{model.reactivated.bySeller.length ? <div className="reactivation-ranking">{model.reactivated.bySeller.slice(0, 5).map((item) => <div className="region-row" key={item.seller}><span>{item.seller}</span><strong>{number.format(item.count)}</strong></div>)}</div> : <p className="muted small-copy">Sem clientes com duas compras no histórico importado e intervalo mínimo de 60 dias.</p>}</div> : <EmptyData label="Importe histórico de vendas com datas e identificador do cliente." />}
      </Panel>
    </div>
  </div>;
}

export default function DashboardScreen({ index, model, onManual }: { index: number; model: DashboardModel; onManual: () => void }) {
  if (index === 0) return <ScreenSales model={model} />;
  if (index === 1) return <ScreenService model={model} />;
  if (index === 2) return <ScreenRankings model={model} />;
  if (index === 3) return <ScreenTrends model={model} />;
  return <ScreenInactive model={model} onManual={onManual} />;
}
