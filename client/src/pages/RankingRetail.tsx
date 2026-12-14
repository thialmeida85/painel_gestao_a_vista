import { Building2 } from "lucide-react";
import CommercialFrame from "@/components/CommercialFrame";
import { money, number } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";
import { SellerRow } from "./Ranking";

const PAGE_SIZE = 8;
function currentPage() { const match = typeof window !== "undefined" ? window.location.pathname.match(/\/ranking\/varejo\/?(\d+)?$/) : null; return Math.max(1, Number(match?.[1] || 1)); }

export default function RankingRetail() {
  const { snapshot, loading } = useCommercialData();
  const all = snapshot.sellers.filter(seller => seller.channel === "Varejo").sort((a, b) => b.value - a.value);
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const page = Math.min(currentPage(), totalPages);
  const sellers = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return <CommercialFrame eyebrow={`Tela 2B · força de vendas · ${page}/${totalPages}`} title="Varejo · ranking completo"><section className="ranking-summary"><div><span className="eyebrow">Varejo</span><strong>{all.length} vendedores</strong><small>Páginas de 8 registros · a TV alterna sem cortar o ranking.</small></div><div className="ranking-summary__metric"><Building2 size={16} /><strong>{money(all.reduce((sum, seller) => sum + seller.value, 0))}</strong><span>valor do canal</span></div><div className="ranking-summary__metric ranking-summary__metric--retail"><strong>{number(all.reduce((sum, seller) => sum + seller.volume, 0))} t</strong><span>volume total</span></div></section>{!all.length && !loading ? <div className="data-empty-state">Nenhum vendedor de varejo real disponível.</div> : <section className="ranking-block ranking-block--tv-full"><div className="ranking-block__heading"><div><Building2 size={16} /><span>Ranking · varejo · página {page}</span></div><small>{all.length} registros no total</small></div><div className="seller-head"><span>#</span><span>Nome / região</span><span>Volume</span><span>Valor total</span><span>Preço médio</span><span>% da meta</span></div><div className="seller-list">{sellers.map((seller, index) => <SellerRow key={`${seller.name}-${seller.region}`} seller={seller} rank={(page - 1) * PAGE_SIZE + index + 1} />)}</div></section>}</CommercialFrame>;
}
