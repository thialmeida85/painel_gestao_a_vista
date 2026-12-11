import { ArrowUpRight, MapPinned, UsersRound } from "lucide-react";
import CommercialFrame from "@/components/CommercialFrame";
import { money, number, Seller } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";

function SellerRow({ seller, rank }: { seller: Seller; rank: number }) {
  return <div className="seller-row"><span className="seller-rank">{String(rank).padStart(2, "0")}</span><div className="seller-name"><strong>{seller.name}</strong><span>{seller.region}</span></div><span>{number(seller.volume)} t</span><span>{money(seller.value)}</span><span>{money(seller.averagePrice)}</span><div className="seller-target"><strong>{seller.targetPercent}%</strong><span><i style={{ width: `${Math.min(100, seller.targetPercent)}%` }} /></span></div></div>;
}

export default function RankingRepresentatives() {
  const { snapshot } = useCommercialData();
  const sellers = snapshot.sellers.filter((seller) => seller.channel === "Atacado" && seller.sellerType === "Representante");
  const total = sellers.reduce((sum, seller) => sum + seller.value, 0);
  return <CommercialFrame eyebrow="Tela 2B · força de vendas" title="Representantes do atacado"><section className="ranking-summary"><div><span className="eyebrow">Atacado · representantes</span><strong>{sellers.length} vendedores em foco</strong><small>Todos os representantes aparecem nesta tela dedicada.</small></div><div className="ranking-summary__metric"><UsersRound size={16} /><strong>{money(total)}</strong><span>valor total</span></div><div className="ranking-summary__metric ranking-summary__metric--retail"><MapPinned size={16} /><strong>{new Set(sellers.map((seller) => seller.region)).size}</strong><span>regiões</span></div></section><section className="ranking-block ranking-block--tv-full"><div className="ranking-block__heading"><div><ArrowUpRight size={16} /><span>Atacado · representantes</span></div><small>{sellers.length} vendedores</small></div><div className="seller-head"><span>#</span><span>Nome / região</span><span>Volume</span><span>Valor total</span><span>Preço médio</span><span>% da meta</span></div><div className="seller-list">{sellers.map((seller, index) => <SellerRow key={`${seller.channel}-${seller.name}`} seller={seller} rank={index + 1} />)}</div></section></CommercialFrame>;
}
