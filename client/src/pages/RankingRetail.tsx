import { Building2 } from "lucide-react";
import CommercialFrame from "@/components/CommercialFrame";
import { money, number } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";
import { SellerRow } from "./Ranking";

export default function RankingRetail() {
  const { snapshot, loading } = useCommercialData();
  const sellers = snapshot.sellers.filter(seller => seller.channel === "Varejo").sort((a, b) => b.value - a.value);
  return <CommercialFrame eyebrow="Tela 2B · força de vendas" title="Varejo · ranking completo"><section className="ranking-summary"><div><span className="eyebrow">Varejo</span><strong>{sellers.length} vendedores</strong><small>Todos os nomes do canal aparecem nesta tela antes dos representantes.</small></div><div className="ranking-summary__metric"><Building2 size={16} /><strong>{money(sellers.reduce((sum, seller) => sum + seller.value, 0))}</strong><span>valor do canal</span></div><div className="ranking-summary__metric ranking-summary__metric--retail"><strong>{number(sellers.reduce((sum, seller) => sum + seller.volume, 0))} t</strong><span>volume total</span></div></section>{!sellers.length && !loading ? <div className="data-empty-state">Nenhum vendedor de varejo real disponível.</div> : <section className="ranking-block ranking-block--tv-full"><div className="ranking-block__heading"><div><Building2 size={16} /><span>Ranking completo · varejo</span></div><small>{sellers.length} registros</small></div><div className="seller-head"><span>#</span><span>Nome / região</span><span>Volume</span><span>Valor total</span><span>Preço médio</span><span>% da meta</span></div><div className="seller-list">{sellers.map((seller, index) => <SellerRow key={`${seller.name}-${seller.region}`} seller={seller} rank={index + 1} />)}</div></section>}</CommercialFrame>;
}
