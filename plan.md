# Plano: Painel Comercial TV

## Escopo aprovado

A primeira versão será um aplicativo web de painel comercial em modo TV. O operador importa arquivos XLSX ou CSV no computador que ficará conectado à TV. Os dados normalizados e as preferências ficam no IndexedDB e no armazenamento local do mesmo navegador. O conteúdo não será enviado ao backend. O usuário poderá reimportar arquivos para atualizar os indicadores.

As três planilhas fornecidas definem os primeiros mapeamentos: pedidos/produção (`GestãodaProdução.xlsx`), clientes inativos (`ClientesInativos.xlsx`) e cotações (`GestãodeCotações.xlsx`). O importador permitirá revisar e ajustar o vínculo entre colunas de cada arquivo e os campos do painel. Os exemplos têm cerca de 59,7 mil, 23,1 mil e 50,2 mil linhas, respectivamente. A planilha de clientes contém telefone e e-mail; esses campos serão descartados na normalização e não aparecerão no painel.

O painel terá cinco telas nativas. Campos ausentes nas planilhas ficam identificados como indisponíveis, sem métricas inventadas. Metas, margem de contribuição, margem II, visitas e NPS ainda dependem de fontes adicionais. Os indicadores de reativação e conversão só serão calculados com chaves e histórico suficientes; a tela deve informar quais dados faltam.

A configuração aceitará URLs de relatórios Looker Studio incorporáveis, uma por tela, como alternativa à visualização nativa. O aplicativo não fará conexão direta ao CRM, Google Sheets ou Looker API nesta etapa. A integração e a sincronização agendada ficam para uma etapa futura, depois de definidos o CRM e as credenciais.

## Modelo de importação

O importador será no navegador, usando uma biblioteca XLSX para ler planilhas e CSV. A leitura de arquivos grandes ocorre em Web Worker para não bloquear controles da tela. A interface mostra nome do arquivo, aba selecionada, quantidade de linhas, cabeçalhos detectados, campos sugeridos e erros de parse. O usuário confirma o mapeamento antes de gravar os dados normalizados no IndexedDB.

Mapeamentos iniciais:

- **Pedidos/vendas:** `Data Nota Fiscal` ou data escolhida, `NF`, `Pedido`, `CanaL`, `Vendedor`, `Região`, `Cliente`, `Peso NF`/`Peso`, `Fat R$`/`Total` e `Status OP`/`Status da Linha`.
- **Clientes inativos:** `Cód. Cliente`, `Nome do Cliente`, `Menor dias última venda`, `Faixa última compra`, `Vendedor`, `Código Região`, `Região`, `Estado` e `Segmento`. Ignorar telefone e e-mail.
- **Cotações:** `NumeroCotacao`, `ChaveEsboco`, `NumeroEsboco`, `PedidoDestino`, `DataCotacao`, `CodCliente`, `Cliente`, `Status`, `Vendedor`, `Total` e `Peso`.

Cada tipo de fonte manterá sua granularidade de linhas. Itens repetidos da mesma cotação serão agregados por identificador, sem contar cada produto como uma cotação. Para conversão por negociação, o operador escolherá uma chave disponível; a interface distinguirá conversão por cotação de conversão por negociação. Não presumir que `ChaveEsboco` seja uma oportunidade sem confirmação do mapeamento.

Datas e números aceitarão formatos comuns de Excel e locais brasileiros, incluindo vírgula decimal. As agregações preservarão os totais das linhas e usarão chaves distintas para pedidos, cotações e clientes. Configuração e dados serão separados; botão de limpeza removerá os dados deste navegador.

## Métricas e limites de dados

Faturamento e peso serão agregados a partir dos campos mapeados. O canal, vendedor e rota/região servirão para filtros e rankings. A fonte de cotações permitirá indicadores de volume e status e poderá alimentar a taxa de conversão depois de definida a chave de negociação.

Positivação será clientes distintos com ao menos um pedido faturado no mês dividido pela carteira ativa apenas quando a carteira e a meta/carteira estiverem disponíveis. Inatividade será classificada em 60–90, 91–120, 121–180 e acima de 180 dias; clientes novos sem compra ficarão em categoria separada. Reativação requer compra no mês corrente e intervalo de pelo menos 60 dias desde a compra anterior.

Margem de contribuição e margem II serão calculadas como razão entre soma da margem em reais e soma do faturamento, nunca como média simples de percentuais. NPS seguirá `(promotores - detratores) / avaliações válidas * 100`, com promotores de 9 a 10, detratores de 0 a 6 e neutros de 7 a 8. O comparativo YoY usará os 12 meses mais recentes contra os mesmos meses do ano anterior. Se o campo necessário não estiver carregado, o cartão ou gráfico exibirá “Sem dados para este indicador”.

## Telas

1. **Vendas e conversão:** faturamento, peso, metas e margem no topo; realizado x meta para Varejo e Atacado; conversão por negociação, cotações únicas, pedidos fechados e valor em aberto. Componentes dependentes de metas ou margem ficam indisponíveis até o usuário carregar esses dados.
2. **Atendimento, visitas e NPS:** visitas realizadas x meta e por rota; NPS total, NPS por região e distribuição de promotores, neutros e detratores. Mostrar estados sem dados quando não houver planilha de visitas/NPS.
3. **Rankings comerciais:** colunas separadas para Varejo, Atacado, Representantes e Outros, ordenáveis por faturamento ou atingimento de meta. Exibir vendedor, rota/região, faturamento, peso e margem conforme disponibilidade.
4. **Evolução e crescimento:** evolução diária do mês e quatro séries YoY: faturamento, peso, margem de contribuição e margem II. Comparar os 12 meses atuais com os 12 correspondentes do ano anterior; metas lineares e margens dependem dos respectivos dados.
5. **Reativação e carteira inativa:** cards de 60–90, 91–120, 121–180 e acima de 180 dias, lista acessível por interação manual, reativados no mês e rankings de reativação/positivação por canal. “Potencial em R$” só será exibido quando houver campo de potencial; limite de crédito não será tratado como potencial.

## Modo TV e Looker Studio

O cabeçalho fixo mostra título da tela, horário da última importação local e faixa resumo de faturamento, peso e atingimento global quando houver metas. Tema escuro usa `#0F172A`/`#111827`, texto de alto contraste e cores semânticas consistentes: verde para meta/alta, vermelho para queda/abaixo e âmbar para alerta. Uma cor ciano identifica a marca sem substituir as cores semânticas.

A rotação alterna as cinco telas a cada 30 segundos. Mouse, toque, teclado ou perda de foco pausam a rotação; a interface mostra o modo manual e um botão para retomar. Após 120 segundos sem atividade, a rotação volta automaticamente. O usuário também pode avançar, voltar e abrir tela cheia. Relatórios incorporados serão configuráveis por tela. Atualizar em segundo plano somente iframes ocultos a cada 15 minutos. Como o Looker Studio é de outra origem, a detecção de interações dentro do iframe depende dos eventos de foco entregues pelo navegador; não acessar seu conteúdo interno.

## Design

**Movimento:** painel de operações comerciais inspirado em terminais de mercado, adaptado para leitura a distância e sem ornamentação de marketing.

**Princípios:** números principais grandes e legíveis; cores reservadas a estado e tendência; densidade organizada em blocos com hierarquia clara; controles manuais discretos.

**Cores:** base azul-marinho quase preta para reduzir brilho na TV; ciano de marca para navegação e dados neutros; verde, vermelho e âmbar reservados a estados de desempenho.

**Layout:** moldura de tela inteira, cabeçalho fixo e conteúdo que muda por painel. Rankings usam colunas verticais; as telas analíticas mantêm áreas de leitura separadas.

**Elementos de assinatura:** faixa de resumo horizontal no cabeçalho; pequenos marcadores de estado nos cartões; linha de destaque ciano para a tela ativa.

**Interação:** controles aparecem ao toque ou movimento e somem após inatividade. Navegação manual sempre interrompe a rotação. A seleção de um card de inatividade abre uma lista sem telefone ou e-mail.

**Animação:** transições curtas de 180–250 ms, barras preenchidas com suavidade e sem movimento contínuo desnecessário. Respeitar `prefers-reduced-motion`.

**Tipografia:** sans-serif de alta legibilidade para títulos e rótulos; números tabulares monoespaçados nos KPIs para facilitar comparação à distância.

**Essência da marca:** leitura imediata do desempenho comercial para equipes e gestores que acompanham resultados em uma TV. Personalidade: objetiva, precisa e operacional.

**Voz:** títulos curtos, valores e períodos explícitos. Exemplos: “Vendas do mês”; “Atualizado após a última importação”.

**Marca:** logotipo textual “PAINEL / COMERCIAL” acompanhado de um símbolo de barras ascendentes. Ciano `#56CFE1` como cor própria.

## Estrutura do projeto

- `client/src/pages/Home.tsx`: shell das telas, navegação e modos TV/manual.
- `client/src/components/dashboard/`: cartões, gráficos, tabelas, estado sem dados e cabeçalho.
- `client/src/components/import/`: fluxo de seleção de arquivos, mapeamento, validação e resultado da importação.
- `client/src/data/`: tipos normalizados, aliases de cabeçalho, parse de datas/números, regras de agregação e KPIs.
- `client/src/workers/`: parser XLSX/CSV executado fora da thread de interface.
- `client/src/storage/`: adaptador IndexedDB, migração de versão e limpeza local.
- `client/src/pages/Settings.tsx`: preferências de rotação, links Looker e mapeamentos salvos.
- `client/src/index.css`: tema e regras responsivas para telas de TV e laptop.

O backend Express já existe no template, mas não processará nem armazenará linhas dos arquivos no MVP. O frontend continua hospedado pelo runtime do projeto.

## Sequência de entrega

1. Preparar diagnóstico TypeScript, declarações de rotas e estrutura de dados local.
2. Implementar parser, mapeamentos e IndexedDB para os três formatos fornecidos.
3. Implementar cálculos, filtros e estados de dados ausentes.
4. Construir as cinco telas e gráficos com os dados importados.
5. Construir a rotação TV, pausa/retomada, tela cheia e configurações de links Looker.
6. Iniciar o Preview, validar tipos, build e disponibilidade HTTP, corrigir problemas e salvar checkpoint.


## Fontes opcionais adicionais

Além das três planilhas enviadas, a tela de configurações aceitará planilhas de metas e de visitas/NPS. Metas podem ser agrupadas por mês, canal, vendedor e região, com faturamento, peso, visitas, carteira ativa e positivação. Eventos podem trazer tipo, data, vendedor, região, cliente, identificador de avaliação, nota de 0 a 10 e identificador de visita. O mapeamento continua editável e campos não fornecidos continuam indisponíveis.
