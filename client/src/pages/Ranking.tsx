import { Building2, Crown, UsersRound } from "lucide-react";
import CommercialFrame from "@/components/CommercialFrame";
import { money, number, Seller } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";

function SellerRow({ seller, rank }: { seller: Seller; rank: number }) {
  return <div className="seller-row"><span className="seller-rank">{String(rank).padStart(2, "0")}</span><div className="seller-name"><strong>{seller.name}</strong><span>{seller.region}</span></div><span>{number(seller.volume)} t</span><span>{money(seller.value)}</span><span>{money(seller.averagePrice)}</span><div className="seller-target"><strong>{seller.targetPercent}%</strong><span><i style={{ width: `${Math.min(100, seller.targetPercent)}%` }} /></span></div></div>;
}

export default function Ranking() {
  const { snapshot } = useCommercialData();
  const wholesaleInternal = snapshot.sellers.filter((seller) => seller.channel === "Atacado" && seller.sellerType === "Interno");
  const retail = snapshot.sellers.filter((seller) => seller.channel === "Varejo");
  return <CommercialFrame eyebrow="Tela 2 · força de vendas" title="Quem está puxando o resultado?"><section className="ranking-summary"><div><span className="eyebrow">Atacado · time interno</span><strong>{wholesaleInternal.length} vendedores em foco</strong><small>O núcleo interno fica sempre visível na TV.</small></div><div className="ranking-summary__metric"><UsersRound size={16} /><strong>{money(wholesaleInternal.reduce((sum, seller) => sum + seller.value, 0))}</strong><span>valor interno</span></div><div className="ranking-summary__metric ranking-summary__metric--retail"><Building2 size={16} /><strong>{number(retail.length)}</strong><span>nomes no varejo</span></div></section><div className="ranking-layout"><div className="ranking-main"><section className="ranking-block ranking-block--tv-full"><div className="ranking-block__heading"><div><Crown size={16} /><span>Atacado · vendedores internos</span></div><small>{wholesaleInternal.length} vendedores</small></div><div className="seller-head"><span>#</span><span>Nome / região</span><span>Volume</span><span>Valor total</span><span>Preço médio</span><span>% da meta</span></div><div className="seller-list">{wholesaleInternal.map((seller, index) => <SellerRow key={seller.name} seller={seller} rank={index + 1} />)}</div></section></div><aside className="ranking-side"><div className="side-title"><span className="eyebrow">Varejo</span><h2>Ranking do canal</h2></div>{retail.map((seller, index) => <div className="mini-seller" key={seller.name}><div><span>{String(index + 1).padStart(2, "0")}</span><strong>{seller.name}</strong><small>{seller.region}</small></div><strong>{seller.targetPercent}%</strong></div>)}<div className="side-callout"><span className="eyebrow">Próxima tela</span><strong>Representantes</strong><small>Todos os vendedores do atacado aparecem na sequência da TV.</small></div></aside></div></CommercialFrame>;
}
