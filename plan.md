# Painel Comercial de Gestão à Vista — plano

## Direção de produto

Construir um painel comercial para TV, com três telas em rotação e leitura imediata. A operação será organizada por varejo e atacado, com dados de vendas, margens, metas, vendedores, histórico mensal e potencial de mercado por cidade/região.

A planilha pública de referência contém abas de varejo/atacado, potencial, benchmarks, base de clientes, rotas e cidades. A pasta pública de apoio lista fontes como `Resumo Comercial.csv`, `MargemResumo_GABR_20261127_envio.xlsx`, `Margem_GABR_20261002.xlsx` e arquivos de gestão de produção/cotações. A sessão conseguiu consultar a estrutura pública da planilha, mas não possui credenciais autenticadas para baixar os arquivos do Drive; portanto, a primeira interface usará dados de demonstração e a importação será o ponto de entrada dos arquivos reais.

## Arquitetura

- **Frontend**: React + TypeScript + Vite, com rotas `/` (Tela 1), `/ranking` (Tela 2), `/historico` (Tela 3) e `/admin`.
- **Backend**: Express com `/api/dashboard`, `/api/imports` e `/api/health`. Os contratos estão isolados para trocar o snapshot de demonstração por consultas materializadas no Neon.
- **Persistência planejada**: Neon PostgreSQL com vendas, margens, metas, vendedores, regiões, cidades, população e coeficiente de consumo de aço. O market share será `vendas dos últimos 12 meses / potencial anual do município`, onde o potencial é população × consumo de aço por cidadão.
- **Ingestão**: CSV/XLSX enviados pela área administrativa, validação de campos e registro de histórico. No próximo passo, as planilhas reais poderão ser mapeadas por fonte para tabelas normalizadas.
- **Entrega**: código novo versionado no GitHub e preparado para Render, com `pnpm build` e `pnpm start` compatíveis com o Dockerfile existente.

## Experiência e design

### Estilos considerados

1. **Centro de controle editorial** (0,04): painel escuro, tipografia grande, sinais de status e densidade operacional.
2. **Sala de operações silenciosa** (0,07): superfície clara, muito espaço negativo e gráficos discretos.
3. **Painel de fábrica cromático** (0,06): alto contraste, blocos fortes e linguagem de comando.

Escolha: **Centro de controle editorial**.

### Design Movement

Uma sala de comando comercial contemporânea: fundo azul-marinho profundo, superfícies elevadas, linhas divisórias finas e acentos que funcionam como sinais de telemetria. Varejo usa teal; atacado usa violeta-azulado, mantendo o mesmo sistema de status.

### Princípios

- Valor e margem primeiro: toda tela começa pelo número que orienta a decisão.
- Varejo e atacado sempre identificáveis: tabs, blocos e legendas não dependem apenas de cor.
- Comparação temporal explícita: ano anterior e meta aparecem junto do realizado.
- Rolagem controlada: representantes entram em um bloco separado, em rolagem vertical lenta, sem esconder os três vendedores internos.

### Filosofia de cor

Azul-marinho transmite estabilidade e foco. Teal é a assinatura de venda saudável e varejo; violeta sinaliza atacado; âmbar pede atenção; coral reserva-se para desvio real. A cor sempre acompanha rótulos.

### Paradigma de layout

Cada tela tem um cabeçalho mínimo, uma régua de contexto e um foco dominante. A Tela 1 é executiva; a Tela 2 é uma tabela de ranking com bloco fixo e bloco rolante; a Tela 3 é analítica, com colunas mensais e linhas de referência, seguida de um mapa de participação territorial em formato de barras e pizza.

### Elementos de assinatura

- Marca `P/AV Comercial` em uma cápsula de telemetria.
- Seletor visual `Varejo / Atacado` com tratamento de cor e rótulo.
- Ponto de conexão pulsante com horário da última atualização.
- Barra de meta e linhas de comparação com ano anterior.

### Interação e animação

A TV alterna entre as três telas em rotação lenta, sem deslocar o layout. A Tela 2 mantém os três vendedores internos visíveis e percorre os representantes em uma faixa vertical suave. Controles manuais ficam disponíveis no rodapé para teste; a atualização de dados acontece a cada 15 segundos.

### Tipografia

Usar `Inter` para números, tabelas e interface, com pesos 500–800. Usar `Space Grotesk` nos títulos de tela e totais. Números principais entre 38–56px; títulos entre 28–36px; metadados entre 10–13px.

### Essência de marca

**O comercial em uma leitura: venda, margem, time e território.** Personalidade: precisa, competitiva e acionável.

## Estrutura de projeto

- `client/src/lib/commercial.ts`: contratos e dados demonstrativos comerciais.
- `client/src/components/CommercialFrame.tsx`: cabeçalho, navegação entre telas e status de atualização.
- `client/src/pages/Home.tsx`: Tela 1, visão executiva de vendas e margens.
- `client/src/pages/Ranking.tsx`: Tela 2, vendedores internos e representantes.
- `client/src/pages/History.tsx`: Tela 3, 12 meses e market share regional.
- `client/src/pages/Admin.tsx`: importação e contrato de planilhas.
- `server/dashboard.ts`: snapshot comercial e endpoint de ingestão.
- Rotas em `client/src/App.tsx` (wouter): `/`, `/ranking`, `/historico`, `/admin`.

## Limites desta entrega

A interface demonstrará a estrutura comercial com dados sintéticos claramente separáveis dos dados importados. O cálculo de market share será representado por contrato e visualização; para produção, o Neon deverá receber população, consumo por cidadão, vendas dos últimos 12 meses e regras de região/cidade vindas das planilhas reais.