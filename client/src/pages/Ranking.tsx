import { Crown, UsersRound } from "lucide-react";
import CommercialFrame from "@/components/CommercialFrame";
import { money, number, Seller } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";

export function percentCell(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return `${Number(value).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

export function SellerRow({ seller, rank }: { seller: Seller; rank: number }) {
  const ytdVolume = seller.ytdVolume ?? seller.volume;
  const ytdValue = seller.ytdValue ?? seller.value;
  const mtdVolume = seller.mtdVolume;
  const mtdValue = seller.mtdValue;
  const hasMtd = mtdVolume !== undefined || mtdValue !== undefined;
  const margin2 = seller.margin2Percent;
  return <div className="seller-row seller-row--wide"><span className="seller-rank">{String(rank).padStart(2, "0")}</span><div className="seller-name"><strong>{seller.name}</strong><span>{seller.region}</span></div><span>{number(ytdVolume)} t</span><span>{money(ytdValue)}</span><span>{hasMtd ? `${number(mtdVolume ?? 0)} t` : "—"}</span><span>{hasMtd ? money(mtdValue ?? 0) : "—"}</span><span>{money(seller.averagePrice)}</span><span>{percentCell(margin2)}</span><span>{percentCell(seller.yearTargetPercent ?? seller.targetPercent)}</span><span>{percentCell(seller.monthTargetPercent)}</span></div>;
}

export function SellerHead() {
  return <div className="seller-head seller-head--wide"><span>#</span><span>Nome / região</span><span>Vol. ano</span><span>Faturamento ano</span><span>Vol. mês</span><span>Faturamento mês</span><span>Preço médio</span><span>MCII</span><span>% meta ano</span><span>% meta mês</span></div>;
}

const PAGE_SIZE = 8;
function currentPage() { const match = typeof window !== "undefined" ? window.location.pathname.match(/\/ranking\/?(\d+)?$/) : null; return Math.max(1, Number(match?.[1] || 1)); }

export default function Ranking() {
  const { snapshot, loading } = useCommercialData();
  const all = snapshot.sellers.filter(seller => seller.channel === "Atacado" && seller.sellerType === "Interno").sort((a, b) => b.value - a.value);
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const page = Math.min(currentPage(), totalPages);
  const sellers = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return <CommercialFrame eyebrow={`Tela 2A · força de vendas · ${page}/${totalPages}`} title="Atacado · vendedores internos"><section className="ranking-summary"><div><span className="eyebrow">Núcleo interno</span><strong>{all.length} vendedores</strong><small>Páginas de 8 registros · a TV alterna sem cortar o ranking.</small></div><div className="ranking-summary__metric"><UsersRound size={16} /><strong>{money(all.reduce((sum, seller) => sum + seller.value, 0))}</strong><span>valor do time</span></div><div className="ranking-summary__metric ranking-summary__metric--retail"><Crown size={16} /><strong>{page}/{totalPages}</strong><span>página atual</span></div></section>{!all.length && !loading ? <div className="data-empty-state">Nenhum vendedor interno real disponível.</div> : <section className="ranking-block ranking-block--tv-full"><div className="ranking-block__heading"><div><Crown size={16} /><span>Ranking · atacado interno · página {page}</span></div><small>{all.length} registros no total</small></div><SellerHead /><div className="seller-list">{sellers.map((seller, index) => <SellerRow key={`${seller.name}-${seller.region}`} seller={seller} rank={(page - 1) * PAGE_SIZE + index + 1} />)}</div></section>}</CommercialFrame>;
}
