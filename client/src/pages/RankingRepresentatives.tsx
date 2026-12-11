import { ArrowUpRight, MapPinned, UsersRound } from "lucide-react";
import CommercialFrame from "@/components/CommercialFrame";
import { money } from "@/lib/commercial";
import { useCommercialData } from "@/components/CommercialDataProvider";
import { SellerRow } from "./Ranking";

const PAGE_SIZE = 8;
function currentPage() { const match = typeof window !== "undefined" ? window.location.pathname.match(/representantes\/?(\d+)?/) : null; return Math.max(1, Number(match?.[1] || 1)); }

export default function RankingRepresentatives() {
  const { snapshot, loading } = useCommercialData();
  const all = snapshot.sellers.filter(seller => seller.channel === "Atacado" && seller.sellerType === "Representante").sort((a, b) => b.value - a.value);
  const totalPages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const page = Math.min(currentPage(), totalPages);
  const sellers = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  return <CommercialFrame eyebrow={`Tela 2C · representantes · ${page}/${totalPages}`} title="Atacado · representantes"><section className="ranking-summary"><div><span className="eyebrow">Sequência de representantes</span><strong>Exibindo {sellers.length} de {all.length}</strong><small>A TV alterna as páginas para mostrar todos os representantes, sem cortar o ranking.</small></div><div className="ranking-summary__metric"><UsersRound size={16} /><strong>{money(all.reduce((sum, seller) => sum + seller.value, 0))}</strong><span>valor total</span></div><div className="ranking-summary__metric ranking-summary__metric--retail"><MapPinned size={16} /><strong>{new Set(all.map(seller => seller.region)).size}</strong><span>regiões</span></div></section>{!all.length && !loading ? <div className="data-empty-state">Nenhum representante real disponível.</div> : <section className="ranking-block ranking-block--tv-full"><div className="ranking-block__heading"><div><ArrowUpRight size={16} /><span>Representantes · página {page}</span></div><small>{all.length} registros no total</small></div><div className="seller-head"><span>#</span><span>Nome / região</span><span>Volume</span><span>Valor total</span><span>Preço médio</span><span>% da meta</span></div><div className="seller-list">{sellers.map((seller, index) => <SellerRow key={`${seller.name}-${seller.region}`} seller={seller} rank={(page - 1) * PAGE_SIZE + index + 1} />)}</div></section>}</CommercialFrame>;
}
