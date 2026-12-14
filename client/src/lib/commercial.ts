export type Channel = "Varejo" | "Atacado";
export type SellerType = "Interno" | "Representante";

export type ChannelSummary = {
  channel: Channel;
  volume: number;
  value: number;
  margin1: number | null;
  margin2: number | null;
  previousYear: number | null;
  targetPercent: number | null;
  averagePrice: number;
  ticket: number;
};

export type Seller = {
  name: string;
  region: string;
  channel: Channel;
  sellerType: SellerType;
  /** Volume (t) e valor (R$) de janeiro até a data de referência (YTD). `volume`/`value` legados = mesmos valores. */
  volume: number;
  value: number;
  ytdVolume?: number;
  ytdValue?: number;
  /** Volume (t) e valor (R$) do dia 1º do mês corrente até a data de referência (MTD). */
  mtdVolume?: number;
  mtdValue?: number;
  /** MCII (margem de contribuição 2) YTD em % da receita; null quando a fonte não traz margem. */
  margin2Percent?: number | null;
  margin2MonthPercent?: number | null;
  /** Preço médio YTD (R$/t). */
  averagePrice: number;
  /** % da meta do ano (YTD realizado / soma das metas mensais de jan até o mês corrente); null sem meta anual. */
  yearTargetPercent?: number | null;
  /** % da meta do mês corrente; null sem meta no mês. */
  monthTargetPercent?: number | null;
  /** Legado: % da meta do ano quando existe; senão a do mês. */
  targetPercent: number | null;
};

export type MonthlyPoint = {
  month: string;
  value: number;
  previousYear: number | null;
  margin1: number | null;
  margin2: number | null;
  averagePrice: number;
  ticket: number;
};

export type RegionShare = { region: string; sales: number; potential: number; share: number; cities: number };

export type CommercialSnapshot = {
  updatedAt: string;
  period: string;
  summaries: ChannelSummary[];
  sellers: Seller[];
  monthly: MonthlyPoint[];
  regions: RegionShare[];
};

export const emptyCommercialSnapshot: CommercialSnapshot = {
  updatedAt: "",
  period: "",
  summaries: [],
  sellers: [],
  monthly: [],
  regions: [],
};

export function money(value: number) { return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }); }
export function compactMoney(value: number) { return value >= 1000000 ? `R$ ${(value / 1000000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : `R$ ${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`; }
export function number(value: number) { return value.toLocaleString("pt-BR"); }
export function formatUpdate(value: string) { return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(value)); }
