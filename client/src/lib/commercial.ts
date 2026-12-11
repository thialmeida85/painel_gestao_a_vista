export type Channel = "Varejo" | "Atacado";
export type SellerType = "Interno" | "Representante";

export type ChannelSummary = {
  channel: Channel;
  volume: number;
  value: number;
  margin1: number;
  margin2: number;
  previousYear: number;
  targetPercent: number;
  averagePrice: number;
  ticket: number;
};

export type Seller = {
  name: string;
  region: string;
  channel: Channel;
  sellerType: SellerType;
  volume: number;
  value: number;
  averagePrice: number;
  targetPercent: number;
};

export type MonthlyPoint = {
  month: string;
  value: number;
  previousYear: number;
  margin1: number;
  margin2: number;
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

export const commercialSnapshot: CommercialSnapshot = {
  updatedAt: "2026-12-11T10:45:00.000Z",
  period: "Acumulado · Jan—Dez 2026",
  summaries: [
    { channel: "Varejo", volume: 1842, value: 3864000, margin1: 28.4, margin2: 21.7, previousYear: 108.6, targetPercent: 94, averagePrice: 2097, ticket: 4430 },
    { channel: "Atacado", volume: 2765, value: 8427500, margin1: 23.8, margin2: 17.9, previousYear: 116.2, targetPercent: 103, averagePrice: 3048, ticket: 11840 },
  ],
  sellers: [
    { name: "Leiz", region: "Sul de MG", channel: "Atacado", sellerType: "Interno", volume: 714, value: 2248000, averagePrice: 3148, targetPercent: 112 },
    { name: "Josiane Frazão", region: "Sul de MG", channel: "Atacado", sellerType: "Interno", volume: 641, value: 1986000, averagePrice: 3098, targetPercent: 106 },
    { name: "Bruna", region: "Sul de MG", channel: "Atacado", sellerType: "Interno", volume: 598, value: 1814500, averagePrice: 3034, targetPercent: 101 },
    { name: "Alessandro", region: "Bragança", channel: "Atacado", sellerType: "Representante", volume: 394, value: 1142000, averagePrice: 2898, targetPercent: 96 },
    { name: "Dyovana", region: "Jundiaí", channel: "Atacado", sellerType: "Representante", volume: 318, value: 968400, averagePrice: 3045, targetPercent: 92 },
    { name: "Peterson", region: "Varginha", channel: "Atacado", sellerType: "Representante", volume: 276, value: 812600, averagePrice: 2944, targetPercent: 87 },
    { name: "Paola", region: "Pouso Alegre", channel: "Atacado", sellerType: "Representante", volume: 249, value: 746300, averagePrice: 2997, targetPercent: 84 },
    { name: "Ariane", region: "Construção Civil", channel: "Varejo", sellerType: "Interno", volume: 486, value: 1048200, averagePrice: 2157, targetPercent: 109 },
    { name: "Leiz Varejo", region: "Bragança", channel: "Varejo", sellerType: "Interno", volume: 432, value: 921400, averagePrice: 2133, targetPercent: 102 },
    { name: "Jéssica", region: "Jundiaí", channel: "Varejo", sellerType: "Representante", volume: 388, value: 798300, averagePrice: 2058, targetPercent: 94 },
  ],
  monthly: [
    { month: "Jan", value: 690, previousYear: 610, margin1: 25.1, margin2: 18.3, averagePrice: 2680, ticket: 9100 },
    { month: "Fev", value: 724, previousYear: 638, margin1: 25.6, margin2: 18.8, averagePrice: 2710, ticket: 9320 },
    { month: "Mar", value: 748, previousYear: 652, margin1: 26.2, margin2: 19.4, averagePrice: 2740, ticket: 9410 },
    { month: "Abr", value: 712, previousYear: 690, margin1: 24.9, margin2: 18.1, averagePrice: 2660, ticket: 9050 },
    { month: "Mai", value: 786, previousYear: 704, margin1: 26.8, margin2: 20.0, averagePrice: 2800, ticket: 9750 },
    { month: "Jun", value: 821, previousYear: 732, margin1: 27.2, margin2: 20.6, averagePrice: 2860, ticket: 10020 },
    { month: "Jul", value: 836, previousYear: 748, margin1: 27.5, margin2: 20.9, averagePrice: 2890, ticket: 10180 },
    { month: "Ago", value: 854, previousYear: 756, margin1: 27.1, margin2: 20.2, averagePrice: 2910, ticket: 10360 },
    { month: "Set", value: 902, previousYear: 790, margin1: 28.0, margin2: 21.1, averagePrice: 2980, ticket: 10820 },
    { month: "Out", value: 941, previousYear: 816, margin1: 28.4, margin2: 21.7, averagePrice: 3020, ticket: 11100 },
    { month: "Nov", value: 978, previousYear: 842, margin1: 28.9, margin2: 22.1, averagePrice: 3060, ticket: 11420 },
    { month: "Dez", value: 1080, previousYear: 914, margin1: 29.1, margin2: 22.4, averagePrice: 3120, ticket: 11900 },
  ],
  regions: [
    { region: "Bragança", sales: 1120, potential: 8200, share: 13.7, cities: 8 },
    { region: "Jundiaí", sales: 980, potential: 6900, share: 14.2, cities: 9 },
    { region: "Varginha", sales: 860, potential: 5100, share: 16.9, cities: 11 },
    { region: "Pouso Alegre", sales: 794, potential: 6300, share: 12.6, cities: 10 },
    { region: "Extrema", sales: 640, potential: 4700, share: 13.6, cities: 7 },
  ],
};

export function money(value: number) { return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }); }
export function compactMoney(value: number) { return value >= 1000000 ? `R$ ${(value / 1000000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : `R$ ${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`; }
export function number(value: number) { return value.toLocaleString("pt-BR"); }
export function formatUpdate(value: string) { return new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(value)); }
