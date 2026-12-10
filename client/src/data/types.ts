export type DatasetKind = "sales" | "quotes" | "inactive" | "targets" | "sellerTargets" | "engagement" | "margin";
export type CellValue = string | number | boolean | null;
export type NormalizedRow = Record<string, CellValue>;

export interface FieldDefinition {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
  autoSuggest?: boolean;
  help?: string;
}

export interface DatasetDefinition {
  kind: DatasetKind;
  title: string;
  description: string;
  fields: FieldDefinition[];
}

export interface ImportedDataset {
  kind: DatasetKind;
  fileName: string;
  importedAt: string;
  rowCount: number;
  mappings: Record<string, string>;
  rows: NormalizedRow[];
}

export interface LocalSettings {
  rotationSeconds: number;
  idleSeconds: number;
  lookerUrls: Record<string, string>;
}

export function normalizeKey(value: unknown) {
  return String(value ?? "")
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ");
}

export function normalizeCustomerKey(value: unknown) {
  return String(value ?? "").trim().replace(/\.0+$/, "").replace(/^0+(?=\d)/, "");
}

const salesFields: FieldDefinition[] = [
  { key: "date", label: "Data do faturamento", required: true, aliases: ["Data Nota Fiscal", "Data de Faturamento", "Data Faturamento", "Data Documento Pedido", "data", "data_venda"] },
  { key: "orderDate", label: "Data do pedido", aliases: ["Data Documento Pedido", "Data Pedido"] },
  { key: "revenue", label: "Faturamento em R$", required: true, aliases: ["Fat R$", "Faturamento", "Valor Faturado", "Total", "faturamento"] },
  { key: "weight", label: "Peso em kg", aliases: ["Peso NF", "Peso", "Peso kg", "peso_kg", "Peso Total"] },
  { key: "channel", label: "Canal", aliases: ["CanaL", "Canal", "channel"] },
  { key: "seller", label: "Vendedor", aliases: ["Vendedor", "Representante", "seller"] },
  { key: "region", label: "Rota / região / DDD", aliases: ["Região", "Rota", "DDD", "rota_ou_ddd"] },
  { key: "customerId", label: "Código do cliente", aliases: ["Cód. Cliente", "CodCliente", "Código Cliente", "id_cliente"] },
  { key: "customer", label: "Nome do cliente", aliases: ["Cliente", "Nome do Cliente", "customer"] },
  { key: "orderId", label: "Número do pedido", aliases: ["Pedido", "PedidoDestino", "id_pedido"] },
  { key: "invoiceId", label: "Número da nota fiscal", aliases: ["NF", "NumeroNF", "Nota Fiscal"] },
  { key: "itemId", label: "Item do PA", aliases: ["Item do PA", "Item PA", "Item do pedido"] },
  { key: "status", label: "Status", aliases: ["Status OP", "Status da Linha", "Status", "status"] },
  { key: "contributionRs", label: "Margem de contribuição em R$", aliases: ["margem_contrib_rs", "Margem Contribuição R$", "Margem de Contribuição R$"] },
  { key: "margin2Rs", label: "Margem II em R$", aliases: ["margem_2_rs", "Margem II R$"] },
];

export const DATASET_DEFINITIONS: DatasetDefinition[] = [
  {
    kind: "sales",
    title: "Pedidos e faturamento",
    description: "Pedidos, notas fiscais, valores, peso, canais e vendedores.",
    fields: salesFields,
  },
  {
    kind: "quotes",
    title: "Cotações",
    description: "Cotações por produto; os itens repetidos serão agrupados pelo número da cotação.",
    fields: [
      { key: "date", label: "Data da cotação", required: true, aliases: ["DataCotacao", "Data Cotação", "data_cotacao"] },
      { key: "orderDate", label: "Data do pedido gerado", aliases: ["DataPedido", "Data Documento Pedido", "Data PV"] },
      { key: "quoteId", label: "Identificador da cotação", required: true, aliases: ["NumeroCotacao", "id_cotacao"] },
      { key: "quoteTime", label: "Hora de inclusão da cotação", aliases: ["HoraAdicaoCotacao", "Hora Cotação"] },
      { key: "negotiationId", label: "Identificador da negociação (opcional)", aliases: ["ChaveEsboco", "id_oportunidade", "chave_negociacao"], autoSuggest: false, help: "Confirme se este campo representa a mesma negociação ao longo de várias cotações. Sem ele, a taxa será identificada como conversão por cotação." },
      { key: "customerId", label: "Código do cliente", aliases: ["CodCliente", "Cód. Cliente", "id_cliente"] },
      { key: "customer", label: "Nome do cliente", aliases: ["Cliente", "Nome do Cliente"] },
      { key: "seller", label: "Vendedor", aliases: ["Vendedor", "Representante"] },
      { key: "value", label: "Valor cotado em R$", aliases: ["Total", "Valor Cotado", "valor_cotado"] },
      { key: "weight", label: "Peso cotado em kg", aliases: ["Peso", "peso_kg"] },
      { key: "status", label: "Status da cotação", aliases: ["Status", "status"] },
      { key: "orderRef", label: "Pedido de destino", aliases: ["PedidoDestino", "id_pedido"] },
    ],
  },
  {
    kind: "inactive",
    title: "Clientes inativos",
    description: "Carteira, dias desde a última venda, faixa de inatividade e responsável.",
    fields: [
      { key: "customerId", label: "Código do cliente", required: true, aliases: ["Cód. Cliente", "CodCliente", "id_cliente"] },
      { key: "customer", label: "Nome do cliente", aliases: ["Nome do Cliente", "Cliente"] },
      { key: "inactiveDays", label: "Dias desde a última venda", aliases: ["Menor dias última venda", "Dias sem comprar", "dias_sem_comprar"] },
      { key: "inactiveBand", label: "Faixa de inatividade", aliases: ["Faixa última compra", "faixa_inatividade"] },
      { key: "seller", label: "Vendedor", aliases: ["Vendedor"] },
      { key: "region", label: "Região / rota", aliases: ["Região", "Código Região", "Rota"] },
      { key: "channel", label: "Tipo de vendedor", aliases: ["Tipo de Vendedor", "Canal"] },
      { key: "potential", label: "Potencial em R$ (não limite de crédito)", aliases: ["Potencial", "Potencial de Compra", "Potencial R$"] },
      { key: "creditLimit", label: "Limite de crédito em R$", aliases: ["Limite de Crédito", "Limite Crédito", "LimiteCredito"] },
      { key: "cellPhone", label: "Celular", aliases: ["Celular", "Telefone Celular", "Fone Celular", "Telefone"] },
      { key: "email", label: "E-mail", aliases: ["E-mail", "Email", "E-mail Principal"] },
      { key: "city", label: "Cidade", aliases: ["Cidade"] },
      { key: "state", label: "Estado", aliases: ["Estado", "UF"] },
      { key: "segment", label: "Segmento B2B", aliases: ["Segmento", "Segmento B2B"] },
    ],
  },
  {
    kind: "targets",
    title: "Metas",
    description: "Opcional: metas mensais por canal, vendedor ou região.",
    fields: [
      { key: "month", label: "Mês / ano-mês", required: true, aliases: ["ano_mes", "Mês", "Competência", "Mes"] },
      { key: "channel", label: "Canal", aliases: ["Canal", "CanaL"] },
      { key: "seller", label: "Vendedor", aliases: ["Vendedor"] },
      { key: "region", label: "Rota / região", aliases: ["Rota", "Região", "rota_ou_ddd"] },
      { key: "revenueTarget", label: "Meta de faturamento", aliases: ["meta_faturamento", "Meta Faturamento", "Meta R$"] },
      { key: "weightTarget", label: "Meta de peso em kg", aliases: ["meta_peso", "Meta Peso"] },
      { key: "visitTarget", label: "Meta de visitas", aliases: ["meta_visitas", "Meta Visitas"] },
      { key: "activePortfolio", label: "Carteira ativa de clientes", aliases: ["Carteira Ativa", "Clientes Ativos", "carteira_ativa"] },
      { key: "positivityTarget", label: "Meta de positivação", aliases: ["meta_positivacao", "Meta Positivação"] },
    ],
  },
  {
    kind: "sellerTargets",
    title: "Metas por vendedor",
    description: "Importa as metas mensais de peso por vendedor e região, incluindo as tabelas de Varejo e Atacado.",
    fields: [
      { key: "month", label: "Mês da meta", required: true, aliases: ["month"] },
      { key: "channel", label: "Canal", required: true, aliases: ["channel"] },
      { key: "seller", label: "Vendedor", required: true, aliases: ["seller"] },
      { key: "region", label: "Região / rota", aliases: ["region"] },
      { key: "weightTarget", label: "Meta de peso em kg", required: true, aliases: ["weightTarget"] },
      { key: "globalWeightTarget", label: "Meta global de peso em kg", aliases: ["globalWeightTarget"] },
    ],
  },
  {
    kind: "engagement",
    title: "Visitas e NPS",
    description: "Opcional: registros de visita e avaliação NPS, com uma linha por evento.",
    fields: [
      { key: "date", label: "Data do evento", required: true, aliases: ["data", "Data", "Data Visita", "Data Avaliação"] },
      { key: "eventType", label: "Tipo (Visita ou NPS)", aliases: ["tipo", "Tipo", "Tipo Evento"] },
      { key: "seller", label: "Vendedor", aliases: ["Vendedor"] },
      { key: "region", label: "Rota / região", aliases: ["Rota", "Região", "rota_regiao"] },
      { key: "customerId", label: "Código do cliente", aliases: ["id_cliente", "Cód. Cliente", "CodCliente"] },
      { key: "customer", label: "Nome do cliente", aliases: ["Cliente", "Nome do Cliente"] },
      { key: "evaluationId", label: "Identificador da avaliação NPS", aliases: ["id_avaliacao", "ID Avaliação", "Numero Avaliação"] },
      { key: "npsScore", label: "Nota NPS (0 a 10)", aliases: ["nota_nps", "Nota NPS", "Nota"] },
      { key: "visitId", label: "Identificador da visita", aliases: ["id_visita", "ID Visita", "Visita"] },
    ],
  },
  {
    kind: "margin",
    title: "Margem de contribuição",
    description: "Importa MCII Reposição e MCII Estoque por vendedor da aba “Por vendedor” do relatório de margem.",
    fields: [
      { key: "month", label: "Mês do relatório", required: true, aliases: ["month"] },
      { key: "channel", label: "Canal", aliases: ["channel"] },
      { key: "seller", label: "Vendedor", required: true, aliases: ["seller"] },
      { key: "region", label: "Região / rota", aliases: ["region"] },
      { key: "netRevenue", label: "Receita líquida em R$", required: true, aliases: ["netRevenue"] },
      { key: "contributionPct", label: "MCII Reposição (%/RL)", aliases: ["contributionPct"] },
      { key: "margin2Pct", label: "MCII Estoque (%/RL)", aliases: ["margin2Pct"] },
    ],
  },
];

export const DEFAULT_SETTINGS: LocalSettings = {
  rotationSeconds: 30,
  idleSeconds: 120,
  lookerUrls: {},
};

export function getDefinition(kind: DatasetKind) {
  return DATASET_DEFINITIONS.find((definition) => definition.kind === kind)!;
}

export function normalizeHeader(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export function suggestMappings(kind: DatasetKind, headers: string[]) {
  const definition = getDefinition(kind);
  const normalizedHeaders = headers.map((header) => normalizeHeader(header));
  const mappings: Record<string, string> = {};
  for (const field of definition.fields) {
    if (field.autoSuggest === false) {
      mappings[field.key] = "";
      continue;
    }
    const aliasKeys = [...field.aliases, field.label].map(normalizeHeader);
    mappings[field.key] = aliasKeys
      .map((alias) => normalizedHeaders.findIndex((header) => header === alias))
      .filter((index) => index >= 0)
      .map((index) => headers[index])[0] ?? "";
  }
  return mappings;
}
