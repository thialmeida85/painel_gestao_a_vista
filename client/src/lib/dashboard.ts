export type MetricStatus = "on-track" | "attention" | "risk";

export type DashboardMetric = {
  id: string;
  label: string;
  shortLabel: string;
  value: number;
  unit: string;
  target: number;
  delta: number;
  status: MetricStatus;
  helper: string;
};

export type TrendPoint = {
  label: string;
  value: number;
  target: number;
};

export type RankingEntry = {
  name: string;
  value: number;
  target: number;
  status: MetricStatus;
};

export type DashboardSnapshot = {
  updatedAt: string;
  source: "demo" | "import" | "api";
  periodLabel: string;
  metrics: DashboardMetric[];
  trend: TrendPoint[];
  ranking: RankingEntry[];
};

export const demoSnapshot: DashboardSnapshot = {
  updatedAt: "2026-12-11T10:45:00.000Z",
  source: "demo",
  periodLabel: "Turno 1 · 07:00 — 15:00",
  metrics: [
    {
      id: "production",
      label: "Produção realizada",
      shortLabel: "Produção",
      value: 842,
      unit: "un",
      target: 960,
      delta: 8.4,
      status: "attention",
      helper: "118 unidades para a meta do turno",
    },
    {
      id: "quality",
      label: "Índice de qualidade",
      shortLabel: "Qualidade",
      value: 98.7,
      unit: "%",
      target: 98,
      delta: 1.2,
      status: "on-track",
      helper: "Acima da meta mínima",
    },
    {
      id: "attendance",
      label: "Presença operacional",
      shortLabel: "Presença",
      value: 94,
      unit: "%",
      target: 96,
      delta: -1.8,
      status: "attention",
      helper: "2 pontos abaixo da meta",
    },
    {
      id: "stops",
      label: "Paradas não planejadas",
      shortLabel: "Paradas",
      value: 3,
      unit: "ocorr.",
      target: 2,
      delta: -33.3,
      status: "risk",
      helper: "Uma ocorrência acima do limite",
    },
  ],
  trend: [
    { label: "07h", value: 88, target: 110 },
    { label: "08h", value: 196, target: 220 },
    { label: "09h", value: 302, target: 330 },
    { label: "10h", value: 421, target: 440 },
    { label: "11h", value: 548, target: 550 },
    { label: "12h", value: 671, target: 660 },
    { label: "13h", value: 764, target: 770 },
    { label: "14h", value: 842, target: 880 },
  ],
  ranking: [
    { name: "Linha A", value: 94, target: 100, status: "on-track" },
    { name: "Linha C", value: 89, target: 100, status: "attention" },
    { name: "Linha B", value: 83, target: 100, status: "attention" },
    { name: "Linha D", value: 71, target: 100, status: "risk" },
  ],
};

export function getStoredSnapshot(): DashboardSnapshot {
  if (typeof window === "undefined") return demoSnapshot;

  try {
    const raw = window.localStorage.getItem("painelgestao:snapshot");
    if (!raw) return demoSnapshot;
    return JSON.parse(raw) as DashboardSnapshot;
  } catch {
    return demoSnapshot;
  }
}

export function saveStoredSnapshot(snapshot: DashboardSnapshot) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("painelgestao:snapshot", JSON.stringify(snapshot));
}

export function statusLabel(status: MetricStatus) {
  return {
    "on-track": "No ritmo",
    attention: "Atenção",
    risk: "Risco",
  }[status];
}

export function formatMetricValue(metric: DashboardMetric) {
  if (metric.unit === "%") return `${metric.value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  return `${metric.value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${metric.unit}`;
}

export function formatTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
