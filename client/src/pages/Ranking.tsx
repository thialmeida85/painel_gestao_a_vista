import { Crown, UsersRound } from "lucide-react";
import CommercialFrame from "@/components/CommercialFrame";
import { money, number, Seller } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";

export function SellerRow({ seller, rank }: { seller: Seller; rank: number }) {
  return <div className="seller-row"><span className="seller-rank">{String(rank).padStart(2, "0")}</span><div className="seller-name"><strong>{seller.name}</strong><span>{seller.region}</span></div><span>{number(seller.volume)} t</span><span>{money(seller.value)}</span><span>{money(seller.averagePrice)}</span><div className="seller-target"><strong>{seller.targetPercent === null ? "não informado" : `${seller.targetPercent.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}</strong><span><i style={{ width: `${Math.min(100, Math.max(0, seller.targetPercent ?? 0))}%` }} /></span></div></div>;
}

const PAGE_SIZE = 8;
function currentPage() { const match = typeof window !== "undefined" ? window.location.pathname.match(/\/ranking\/?(\d+)?$/) : null; return Math.max(1, Number(match?.[1] || 1)); }

export default function Ranking() {
  const { snapshot, loading } = useCommercialData();
  const all = snapshot.sellers.filter(seller => seller.channel === "Atacado" && seller.sellerType === "Interno").sort((a, b) => b.value - a.value);
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const page = Math.min(currentPage(), totalPages);
  const sellers = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return <CommercialFrame eyebrow={`Tela 2A · força de vendas · ${page}/${totalPages}`} title="Atacado · vendedores internos"><section className="ranking-summary"><div><span className="eyebrow">Núcleo interno</span><strong>{all.length} vendedores</strong><small>Páginas de 8 registros · a TV alterna sem cortar o ranking.</small></div><div className="ranking-summary__metric"><UsersRound size={16} /><strong>{money(all.reduce((sum, seller) => sum + seller.value, 0))}</strong><span>valor do time</span></div><div className="ranking-summary__metric ranking-summary__metric--retail"><Crown size={16} /><strong>{page}/{totalPages}</strong><span>página atual</span></div></section>{!all.length && !loading ? <div className="data-empty-state">Nenhum vendedor interno real disponível.</div> : <section className="ranking-block ranking-block--tv-full"><div className="ranking-block__heading"><div><Crown size={16} /><span>Ranking · atacado interno · página {page}</span></div><small>{all.length} registros no total</small></div><div className="seller-head"><span>#</span><span>Nome / região</span><span>Volume</span><span>Valor total</span><span>Preço médio</span><span>% da meta</span></div><div className="seller-list">{sellers.map((seller, index) => <SellerRow key={`${seller.name}-${seller.region}`} seller={seller} rank={(page - 1) * PAGE_SIZE + index + 1} />)}</div></section>}</CommercialFrame>;
}
