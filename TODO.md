# Entregas do Painel Comercial TV

## Importação local de arquivos
- [ ] Importar XLSX e CSV pelo navegador da TV, selecionar aba quando houver mais de uma, revisar campos reconhecidos e permitir corrigir o mapeamento antes de importar.
- [ ] Reconhecer os formatos de pedidos/produção (`Data Documento Pedido`, `Pedido`, `CanaL`, `Vendedor`, `Região`, `Cliente`, `Peso`, `Total`, `Data Nota Fiscal`, `NF`, `Fat R$`, `Status OP`), clientes inativos (`Cód. Cliente`, `Nome do Cliente`, `Menor dias última venda`, `Faixa última compra`, `Vendedor`, `Região`, `Segmento`) e cotações (`NumeroCotacao`, `ChaveEsboco`, `NumeroEsboco`, `PedidoDestino`, `DataCotacao`, `CodCliente`, `Status`, `Vendedor`, `Total`, `Peso`).
- [ ] Aceitar arquivos com cerca de 60 mil linhas sem bloquear os controles; normalizar datas e números, preservar os identificadores e agregar linhas de produtos sem contar item como pedido/cotação.
- [ ] Manter os dados e configurações no navegador/dispositivo da TV após recarregar a página; permitir atualizar por nova importação e apagar os dados locais.
- [ ] Não enviar linhas importadas ao servidor. Descartar telefone e e-mail na leitura de ClientesInativos e não os exibir no painel.

## Regras de negócio e indicadores
- [ ] Calcular conversão por oportunidade/negociação com contagem distinta da chave selecionada, dividindo negociações ganhas por negociações abertas; quando não existir identificador adequado, permitir agrupar cotações por cliente em semana ou sessão menor que sete dias. Uma negociação com várias cotações conta como convertida se qualquer cotação da janela virar pedido. Mostrar conversão por negociação em destaque e total de cotações como indicador de apoio.
- [ ] Calcular positivação como clientes distintos com pelo menos um pedido faturado no mês dividido pela carteira ativa do vendedor/rota, apenas quando a carteira necessária estiver disponível.
- [ ] Classificar inatividade em 60–90, 91–120, 121–180 e acima de 180 dias. Contabilizar reativação no mês somente quando a última compra pertence ao mês atual e a diferença para a compra anterior for de pelo menos 60 dias.
- [ ] Converter peso em toneladas quando apropriado, comparar realizado com meta e exibir atingimento apenas quando a meta correspondente tiver sido importada.
- [ ] Calcular margem de contribuição percentual como soma de margem em reais dividida pela soma do faturamento; calcular margem II percentual da mesma forma. Nunca usar média simples de percentuais por linha.
- [ ] Calcular NPS como (avaliações distintas com nota >= 9 menos avaliações distintas com nota <= 6) / total de avaliações distintas * 100. Usar verde para >=75, amarelo para 50–74 e vermelho para <50.
- [ ] Comparar os 12 meses mais recentes com os 12 meses anteriores sem blending em tempo real. Séries incluem faturamento, peso, margem de contribuição e margem II; campos sem fonte devem exibir “Sem dados para este indicador”.

## Cabeçalho e Tela 0 — Vendas e conversão
- [ ] Exibir em todas as telas o título atual, data/hora da última importação/sincronização e ticker de faturamento do mês, peso total e % da meta global quando disponível.
- [ ] Mostrar cards de faturamento total, peso total (realizado x meta e %), margem de contribuição % e positivação %; sinalizar cada indicador cuja meta ou coluna ainda não esteja disponível.
- [ ] Separar Varejo e Atacado com volume/faturamento, meta e % atingido em barra de progresso.
- [ ] Exibir conversão cotação x pedido por negociação/cliente, volume de cotações únicas, pedidos fechados e valor em aberto quando os campos de status e valor estiverem disponíveis.

## Tela 1 — Atendimento, visitas e NPS
- [ ] Mostrar visitas realizadas pelos externos (total x meta e %) e gráfico/tabela por rota com % da meta, quando a fonte de visitas e metas estiver carregada.
- [ ] Mostrar NPS total, barras de NPS por região do Varejo e distribuição de promotores, neutros e detratores, quando avaliações estiverem carregadas.

## Tela 2 — Rankings comerciais
- [ ] Exibir colunas verticais separadas para Varejo, Atacado, Representantes Comerciais e Outros; permitir ordenar por faturamento ou % da meta.
- [ ] Varejo: vendedor, rota, faturamento/peso, % da meta e margem % quando disponível.
- [ ] Atacado: vendedor, região/DDD, faturamento/peso, % da meta e margem % quando disponível.
- [ ] Representantes: representante, região/DDD, faturamento/peso e % da meta quando disponível.
- [ ] Outros: bloco compacto de resumo/ranking.

## Tela 3 — Evolução e crescimento
- [ ] Mostrar série dia a dia do mês atual com realizado diário ou acumulado contra meta linear quando houver meta carregada.
- [ ] Mostrar grid 2x2 dos últimos 12 meses contra os 12 meses anteriores: faturamento, peso/volume, margem de contribuição % e margem II %.

## Tela 4 — Reativação e carteira inativa
- [ ] Mostrar cards acessíveis de clientes inativos nas faixas 60–90, 91–120, 121–180 e acima de 180 dias, com quantidade e potencial em R$ somente se o campo de potencial for fornecido.
- [ ] Mostrar clientes reativados no mês (quantidade e valor recuperado) e ranking de vendedores por reativação e positivação, segmentado por canal, se houver histórico e campos suficientes.
- [ ] Não tratar limite de crédito como potencial de venda. Mostrar nomes somente em lista aberta por interação manual; não mostrar telefone ou e-mail.

## Modo TV e relatórios incorporados
- [ ] Rotacionar automaticamente as cinco telas, por padrão a cada 30 segundos, sem recriar todos os relatórios a cada troca.
- [ ] Pausar ao detectar mouse/toque/teclado ou perda de foco; mostrar “Modo Manual” e botão “Retomar”. Retomar após 120 segundos sem interação.
- [ ] Permitir avanço/retorno manual e tela cheia; adaptar layout a uma TV widescreen e também a notebook.
- [ ] Permitir configurar até cinco links incorporáveis do Looker Studio. Manter iframes pré-carregados e alternar visibilidade; atualizar apenas iframes ocultos a cada 15 minutos.
- [ ] Como iframes do Looker são de outra origem, usar apenas eventos que o navegador expõe, sem tentar ler o DOM interno do relatório.

## Integrações futuras fora do primeiro MVP
- [ ] Definir CRM e credenciais antes de implementar chamadas autenticadas, carga incremental e sincronização agendada com Google Sheets. Manter meses fechados congelados e atualizar apenas registros do mês atual/dia corrente quando essa etapa for autorizada.
- [ ] Na integração futura, preparar fatos de vendas, cotações e visitas/NPS, dimensão de metas, série YoY e status de clientes com as granularidades e campos descritos no blueprint original.


## Fontes opcionais de metas e atendimento
- [ ] Permitir importar uma planilha de metas com mês, canal, vendedor, região, meta de faturamento, meta de peso, meta de visitas, carteira ativa e meta de positivação.
- [ ] Permitir importar uma planilha de eventos de visita/NPS com data, tipo, vendedor, região, cliente, identificador de avaliação, nota de 0 a 10 e identificador de visita.
- [ ] Usar contagem distinta de identificadores de avaliação/visita quando mapeados e manter valores desconhecidos como indisponíveis, sem assumir que `ChaveEsboco` identifica uma oportunidade antes de confirmação.
