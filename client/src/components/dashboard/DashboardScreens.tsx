import { useMemo, useState } from "react";
import { BarChart3, ChevronLeft, ChevronRight, CircleHelp, Factory, Gauge, ShoppingCart, Users, Wallet } from "lucide-react";
import {
  Area, CartesianGrid, ComposedChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { classifyRankingGroup, type DashboardModel, type RankingGroup } from "@/data/analytics";

const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const compactMoney = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", notation: "compact", maximumFractionDigits: 1 });
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const percent = (value: number | null) => value === null || !Number.isFinite(value) ? "—" : `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const kValue = (value: number | null, formatter = money) => value === null || !Number.isFinite(value) ? "—" : formatter.format(value);
const channelKey = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const axisText = { fill: "var(--foreground)", fontSize: 14 };
const tooltipStyle = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 12, color: "var(--popover-foreground)", fontSize: 14 };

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
  const retail = model.channelTotals.find((item) => channelKey(item.channel) === "varejo");
  const wholesale = model.channelTotals.find((item) => channelKey(item.channel) === "atacado");
  const representatives = model.channelTotals.find((item) => channelKey(item.channel) === "representantes");
  const retailTotal = retail ?? { revenue: 0, weight: 0, targetRevenue: null, targetWeight: null };
  const wholesaleTotal = {
    revenue: (wholesale?.revenue ?? 0) + (representatives?.revenue ?? 0),
    weight: (wholesale?.weight ?? 0) + (representatives?.weight ?? 0),
    targetRevenue: [wholesale?.targetRevenue, representatives?.targetRevenue].every((value) => value !== null && value !== undefined)
      ? (wholesale?.targetRevenue ?? 0) + (representatives?.targetRevenue ?? 0)
      : wholesale?.targetRevenue ?? representatives?.targetRevenue ?? null,
    targetWeight: wholesale?.targetWeight ?? null,
  };
  const revenueAchievement = model.targetRevenue && model.revenue !== null ? model.revenue / model.targetRevenue * 100 : null;
  const weightAchievement = model.targetWeight && model.weight !== null ? model.weight / model.targetWeight * 100 : null;
  return <div className="screen-content sales-screen">
    <div className="metric-grid four">
      <MetricCard title="Pedidos distintos" value={model.hasSales ? number.format(model.orderCount) : "—"} detail={`Ticket ${kValue(model.ticketAverage)} · ${model.pricePerKg === null ? "—" : `${money.format(model.pricePerKg)}/kg`}`} icon={ShoppingCart} tone="cyan" />
      <MetricCard title="Margem contribuição" value={percent(model.contributionPct)} detail={`Margem II ${percent(model.margin2Pct)}`} icon={BarChart3} tone="amber" />
      <MetricCard title="Positivação" value={percent(model.positivityPct)} detail={model.activePortfolio === null ? `${number.format(model.positiveCustomers)} clientes com compra · carteira não importada` : `${number.format(model.positiveCustomers)} de ${number.format(model.activePortfolio)} clientes`} icon={Users} tone="blue" progress={model.positivityPct} />
      <MetricCard title="Meta global" value={percent(revenueAchievement)} detail={`Faturamento · Peso ${percent(weightAchievement)}`} icon={Wallet} tone="green" progress={revenueAchievement} />
    </div>

    {!model.hasSales && <div className="empty-banner"><FilePrompt /> <div><strong>Importe a planilha de pedidos para preencher o painel.</strong><span>As métricas serão calculadas a partir das linhas carregadas neste dispositivo.</span></div></div>}

    <Panel title="Resultado por canal" kicker="REALIZADO × META GLOBAL DE PESO" className="channel-panel">
      {model.hasSales ? <div className="channel-grid">
        <ChannelCard title="Varejo" revenue={retailTotal.revenue} weight={retailTotal.weight} target={retailTotal.targetRevenue} targetWeight={retailTotal.targetWeight} />
        <ChannelCard title="Atacado · ATF + ATR" revenue={wholesaleTotal.revenue} weight={wholesaleTotal.weight} target={wholesaleTotal.targetRevenue} targetWeight={wholesaleTotal.targetWeight} />
      </div> : <EmptyData label="Importe pedidos para ver Varejo e Atacado." />}
    </Panel>

    <div className="sales-bottom-grid single-panel">
      <Panel title="Cotações e pedidos" kicker="CONVERSÃO">
        {model.quotes.hasQuotes ? <div className="conversion-content">
          <div className="conversion-hero"><strong>{percent(model.quotes.conversionPct)}</strong><span>conversão {model.quotes.basis}</span></div>
          <div className="conversion-stats"><div><span>Cotações únicas</span><strong>{number.format(model.quotes.count ?? 0)}</strong></div><div><span>Convertidas</span><strong className="text-good">{number.format(model.quotes.converted ?? 0)}</strong></div><div><span>Em aberto</span><strong>{number.format(model.quotes.openCount ?? 0)}</strong></div><div><span>Valor em aberto</span><strong>{kValue(model.quotes.openValue)}</strong></div><div className="conversion-time"><span>Tempo médio Cotação → PV</span><strong>{model.quotes.averageDays === null ? "—" : `${model.quotes.averageDays.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`}</strong></div></div>
        </div> : <EmptyData label="Importe uma planilha de cotações para calcular conversão." />}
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
      {model.visits.count !== null ? <div className="visits-layout"><div className="visit-big"><span>Visitas realizadas</span><strong>{number.format(model.visits.count)}</strong><div>{model.visits.target === null ? "Meta não importada" : `${number.format(model.visits.target)} meta · ${percent(model.visits.target ? model.visits.count / model.visits.target * 100 : null)}`}</div></div><div className="region-bars">{model.visits.byRegion.length ? model.visits.byRegion.slice(0, 8).map((item) => {
        const attainment = item.target && item.target > 0 ? item.count / item.target * 100 : null;
        const relative = item.target && item.target > 0 ? item.count / item.target * 100 : item.count / Math.max(1, model.visits.byRegion[0]?.count ?? 1) * 100;
        const tone = attainment === null ? "neutral" : attainment >= 100 ? "good" : attainment >= 70 ? "warn" : "bad";
        return <div className="visit-region-row" key={item.region}><div className="visit-region-label"><span>{item.region}</span><strong>{number.format(item.count)}{item.target === null ? "" : ` / ${number.format(item.target)} · ${percent(attainment)}`}</strong></div><div className={`mini-meter ${tone}`}><span style={{ width: `${Math.max(item.count ? 4 : 0, Math.min(100, relative))}%` }} /></div></div>;
      }) : <EmptyData compact label="Sem visitas por região." />}</div></div> : <EmptyData label="Importe uma planilha de visitas para calcular este painel." />}
    </Panel>
    <Panel title="NPS do cliente" kicker="EXPERIÊNCIA" className="nps-panel">
      {model.nps.score !== null ? <div className="nps-layout"><div className={`nps-gauge ${npsTone}`} style={{ "--nps-angle": `${npsAngle * 1.8}deg` } as React.CSSProperties}><div className="nps-gauge-inner"><Gauge size={20} /><strong>{Math.round(model.nps.score)}</strong><span>NPS</span></div></div><div className="nps-detail"><div className="nps-threshold"><span className={`status-dot ${npsTone}`} />{model.nps.score >= 75 ? "Excelente" : model.nps.score >= 50 ? "Atenção" : "Abaixo do esperado"}<span className="muted">· {number.format(model.nps.total)} avaliações</span></div><div className="nps-breakdown">{distribution.map((item) => {
        const share = model.nps.total ? item.value / model.nps.total * 100 : 0;
        return <div className="nps-bar-row" key={item.name}><div><span>{item.name}</span><strong>{percent(share)} ({number.format(item.value)})</strong></div><div className="mini-meter"><span style={{ width: `${share}%`, background: item.color }} /></div></div>;
      })}</div></div><div className="nps-regions">{model.nps.byRegion.slice(0, 5).map((item) => {
        const tone = item.score >= 75 ? "good" : item.score >= 50 ? "warn" : "bad";
        return <div className="nps-region-row" key={item.region}><span>{item.region}</span><strong className={tone}>{Math.round(item.score)}</strong><small>{number.format(item.total)} avaliações</small></div>;
      })}</div></div> : <EmptyData label="Importe avaliações com notas de 0 a 10 para calcular o NPS." />}
    </Panel>
  </div>;
}

function ScreenRankings({ model }: { model: DashboardModel }) {
  const [sortBy, setSortBy] = useState<"revenue" | "weight" | "attainment" | "margin">("revenue");
  const groups: Array<{ title: string; key: RankingGroup }> = [
    { title: "Varejo", key: "retail" },
    { title: "Atacado", key: "wholesale" },
    { title: "Representantes", key: "representatives" },
    { title: "Outros canais", key: "other" },
  ];
  return <div className="screen-content ranking-screen">
    <div className="ranking-sort-toolbar"><label htmlFor="ranking-sort">Ordenar por</label><select id="ranking-sort" value={sortBy} onChange={(event) => setSortBy(event.target.value as "revenue" | "weight" | "attainment" | "margin")}><option value="revenue">Faturamento</option><option value="weight">Peso</option><option value="attainment">% da meta</option><option value="margin">Margem</option></select></div>
    {groups.map((group) => {
      const items = model.rankings.filter((row) => classifyRankingGroup(row.seller, row.channel) === group.key)
        .sort((a, b) => {
          if (sortBy === "weight") return b.weight - a.weight;
          if (sortBy === "attainment") return (b.targetWeight && b.targetWeight > 0 ? b.weight / b.targetWeight : -1) - (a.targetWeight && a.targetWeight > 0 ? a.weight / a.targetWeight : -1);
          if (sortBy === "margin") return (b.marginPct ?? Number.NEGATIVE_INFINITY) - (a.marginPct ?? Number.NEGATIVE_INFINITY);
          return b.revenue - a.revenue;
        });
      const sellerCount = new Set(items.map((item) => item.seller.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase())).size;
      return <Panel key={group.title} title={group.title} kicker={`${sellerCount} VENDEDORES`} className="ranking-panel">
        {items.length ? <div className="ranking-table-wrap"><table className="ranking-table"><thead><tr><th>Vendedor</th><th>Rota / região</th><th>Faturamento</th><th>Peso</th><th>% meta peso</th><th>Margem %</th></tr></thead><tbody>{items.map((item, index) => {
          const attainment = item.targetWeight && item.targetWeight > 0 ? item.weight / item.targetWeight * 100 : null;
          return <tr key={`${item.seller}-${item.channel}`}><td><span className="rank-number">{String(index + 1).padStart(2, "0")}</span>{item.seller}</td><td>{item.region}</td><td className="numeric">{compactMoney.format(item.revenue)}</td><td className="numeric">{(item.weight / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} t</td><td>{attainment === null ? <span className="muted">—</span> : <span className={attainment >= 100 ? "text-good" : "text-warn"}>{percent(attainment)}</span>}</td><td>{percent(item.marginPct)}</td></tr>;
        })}</tbody></table></div> : <EmptyData compact label={model.hasSales ? "Sem vendas para este canal." : "Importe pedidos para gerar rankings."} />}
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
  return <Panel title={title} kicker="12 MESES × ANO ANTERIOR"><div className="trend-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ top: 6, right: 10, left: -14, bottom: 0 }}><CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="label" tick={axisText} axisLine={false} tickLine={false} interval={2} /><YAxis tick={axisText} axisLine={false} tickLine={false} tickFormatter={(value) => formatter(Number(value))} width={54} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => formatter(Number(value))} labelStyle={{ color: "var(--popover-foreground)" }} /><Line type="monotone" dataKey={String(currentKey)} name="Atual" stroke="#f18008" strokeWidth={2.5} dot={false} connectNulls /><Line type="monotone" dataKey={String(previousKey)} name="Ano anterior" stroke="#71819a" strokeWidth={2} strokeDasharray="5 5" dot={false} connectNulls /></LineChart></ResponsiveContainer></div></Panel>;
}

function ScreenTrends({ model }: { model: DashboardModel }) {
  const dailyHasData = model.daily.some((item) => item.revenue > 0);
  return <div className="screen-content trends-screen">
    <Panel title="Ritmo de faturamento do mês" kicker="ACUMULADO DIÁRIO" className="daily-panel">
      {dailyHasData ? <div className="daily-chart"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={model.daily} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}><CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 5" vertical={false} /><XAxis dataKey="day" tick={axisText} axisLine={false} tickLine={false} interval={Math.max(0, Math.floor(model.daily.length / 15))} /><YAxis tick={axisText} axisLine={false} tickLine={false} tickFormatter={(value) => compactMoney.format(Number(value))} width={68} /><Tooltip contentStyle={tooltipStyle} formatter={(value) => compactMoney.format(Number(value))} labelFormatter={(label) => `Dia ${label}`} /><Area type="monotone" dataKey="cumulative" name="Faturamento acumulado" fill="#f18008" fillOpacity={0.12} stroke="#f18008" strokeWidth={2.5} /><Line type="monotone" dataKey="target" name="Meta linear" stroke="#f18008" strokeDasharray="6 4" dot={false} connectNulls /></ComposedChart></ResponsiveContainer></div> : <EmptyData label="Importe o histórico de vendas para ver a evolução diária." />}
    </Panel>
    <div className="trend-grid">
      <TrendPanel title="Faturamento" currentKey="revenue" previousKey="previousRevenue" data={model.monthly} moneyValue />
      <TrendPanel title="Peso / volume" currentKey="weight" previousKey="previousWeight" data={model.monthly} suffix=" t" />
      <TrendPanel title="Margem de contribuição" currentKey="contributionPct" previousKey="previousContributionPct" data={model.monthly} suffix="%" />
      <TrendPanel title="Margem II" currentKey="margin2Pct" previousKey="previousMargin2Pct" data={model.monthly} suffix="%" />
    </div>
  </div>;
}

function ScreenInactive({ model, onManual }: { model: DashboardModel; onManual: () => void }) {
  const [selectedBand, setSelectedBand] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const pageSize = 15;
  const bandRows = useMemo(() => selectedBand
    ? model.inactiveClients.filter((client) => client.band === selectedBand).sort((a, b) => (b.days ?? -1) - (a.days ?? -1))
    : [], [model.inactiveClients, selectedBand]);
  const totalPages = Math.ceil(bandRows.length / pageSize);
  const visibleRows = bandRows.slice(page * pageSize, (page + 1) * pageSize);
  const maxSegmentCount = Math.max(1, ...model.inactiveSummary.topSegments.map((item) => item.count));
  const maxSellerTypeCount = Math.max(1, ...model.inactiveSummary.bySellerType.map((item) => item.count));
  return <div className="screen-content inactive-screen">
    <div className="inactive-cards">{model.inactivity.map((item, index) => <button type="button" className={`inactive-card band-${index} ${selectedBand === item.band ? "selected" : ""}`} onClick={() => { onManual(); setPage(0); setSelectedBand((current) => current === item.band ? null : item.band); }} key={item.band}>
      <span className="inactive-card-top"><span>{item.band}</span><Users size={16} /></span><strong>{number.format(item.count)}</strong><small>clientes na faixa</small><div className="inactive-potential">{compactMoney.format(item.creditLimit)} em limite</div><small>{number.format(item.approvedCreditCount)} c/ crédito aprovado</small>
    </button>)}</div>
    <div className="inactive-bottom-grid">
      <Panel title={selectedBand ? `Clientes · ${selectedBand}` : "Raio-X da carteira inativa"} kicker={selectedBand ? "LISTA MANUAL" : "CARTEIRA"} className="inactive-list-panel">
        {selectedBand ? bandRows.length ? <div className="inactive-table-wrap"><table className="ranking-table"><thead><tr><th>Cliente</th><th>Vendedor</th><th>Região</th><th>Inatividade</th><th>Limite</th></tr></thead><tbody>{visibleRows.map((client) => <tr key={client.id}><td>{client.name}</td><td>{client.seller}</td><td>{client.region}</td><td>{number.format(client.days ?? 0)} dias</td><td className="numeric">{money.format(client.creditLimit)}</td></tr>)}</tbody></table><div className="inactive-pagination"><span>{number.format(bandRows.length)} clientes · página {page + 1} de {totalPages}</span><button type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={page === 0} aria-label="Página anterior"><ChevronLeft size={16} /></button><button type="button" onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))} disabled={page + 1 >= totalPages} aria-label="Próxima página"><ChevronRight size={16} /></button></div></div> : <EmptyData compact label="Nenhum cliente nesta faixa." /> : model.inactiveClients.length ? <div className="inactive-insights">
          <div className="inactive-insight-section">
            <div className="inactive-insight-heading"><span><Factory size={16} /> Top segmentos B2B</span><strong className="client-final-badge">Cliente Final · {number.format(model.inactiveSummary.clientFinalCount)}</strong></div>
            {model.inactiveSummary.topSegments.length ? model.inactiveSummary.topSegments.map((item) => <div className="inactive-bar-row" key={item.segment}><span>{item.segment}</span><div className="mini-meter"><span style={{ width: `${item.count / maxSegmentCount * 100}%` }} /></div><strong>{number.format(item.count)}</strong></div>) : <EmptyData compact label="Sem segmento B2B identificado." />}
          </div>
          <div className="inactive-insight-section">
            <div className="inactive-insight-heading"><span>Inativos por tipo de vendedor</span></div>
            {model.inactiveSummary.bySellerType.map((item) => <div className="inactive-bar-row seller-type-row" key={item.sellerType}><span>{item.sellerType}</span><div className="mini-meter"><span style={{ width: `${item.count / maxSellerTypeCount * 100}%` }} /></div><strong>{number.format(item.count)}</strong></div>)}
          </div>
          <div className="inactive-health-kpis">
            <div><span>Cadastrados sem compra</span><strong>{number.format(model.inactiveSummary.noPurchaseCount)}</strong></div>
            <div><span>Acionáveis · celular</span><strong>{percent(model.inactiveSummary.actionablePhonePct)}</strong></div>
            <div><span>Com crédito aprovado</span><strong>{number.format(model.inactiveSummary.approvedCreditCount)}</strong></div>
          </div>
        </div> : <EmptyData label="Importe a planilha de clientes inativos." />}
      </Panel>
      <Panel title="Reativação no mês" kicker="RECUPERAÇÃO">
        {model.reactivated.count !== null ? <div className="reactivation-summary">
          <div className="reactivation-topline"><div className="reactivation-number"><strong>{number.format(model.reactivated.count)}</strong><span>clientes reativados</span></div><div className="reactivation-value"><span>Faturamento recuperado</span><strong>{kValue(model.reactivated.recoveredRevenue)}</strong></div></div>
          <div className="reactivation-kpis"><div><span>Ticket médio</span><strong>{kValue(model.reactivated.ticketAverage)}</strong></div><div><span>Taxa de reativação</span><strong>{percent(model.reactivated.ratePct)}</strong></div></div>
          <div className="reactivation-bands"><span>Origem por faixa de inatividade</span><div>{model.reactivated.byBand.map((item, index) => <span className={`band-segment band-${index}`} key={item.band} style={{ width: `${model.reactivated.count ? item.count / model.reactivated.count * 100 : 0}%` }} title={`${item.band}: ${number.format(item.count)}`} />)}</div><small>{model.reactivated.byBand.map((item) => `${item.band.replace(" dias", "")}: ${number.format(item.count)}`).join(" · ")}</small></div>
          {model.reactivated.bySeller.length ? <div className="reactivation-ranking"><div className="reactivation-ranking-heading"><span>Vendedor</span><span>Reativados</span><span>Recuperado</span></div>{model.reactivated.bySeller.slice(0, 6).map((item) => <div className="reactivation-ranking-row" key={item.seller}><span>{item.seller}</span><strong>{number.format(item.count)}</strong><strong>{compactMoney.format(item.revenue)}</strong></div>)}</div> : <p className="muted small-copy">Nenhum cliente da base de inativos foi reativado neste mês.</p>}
        </div> : <EmptyData label="Importe vendas e a base de clientes inativos para calcular a reativação." />}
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
