# Painel Comercial TV

React / Express / tRPC / Drizzle starter, adapted from the Sandbox web-db-user template.

- `pnpm dev`: development server; honors `PORT` (default 3000).
- `pnpm build` / `pnpm start`: build and serve `dist/index.js` and `dist/public/`.
- `pnpm db:migrate`: apply checked-in migrations. `pnpm db:push`: generate and apply new schema changes.
- `pnpm check` / `pnpm test`: types and application tests.

## Configuração local

Copie `.env.example` para `.env` e ajuste as variáveis necessárias. O `.env` é local e não deve ser enviado ao Git.

O painel MVP não exige banco nem credenciais de plataforma: planilhas e configurações são armazenadas no IndexedDB do navegador. Login OAuth e registros de usuários são opcionais e exigem as variáveis da plataforma e uma conexão PostgreSQL.

O painel oferece modo claro (fundo cinza 15%, cards brancos, texto azul e detalhes laranja) e modo escuro (formato azul-marinho atual). Alterne pelo botão no cabeçalho; a preferência fica salva neste navegador.

`server/_core/publicConfig.ts` exposes only named public runtime values. Private keys stay server-side. The platform serves managed `/manus-storage/` assets; the application does not register a second proxy.

## Fontes e regras do painel

- **Gestão da Produção:** única fonte de faturamento e peso. O painel considera notas fiscais com faturamento positivo, exclui cancelamentos/devoluções e deduplica por pedido, NF e item.
- **MargemResumo:** alimenta MCII Reposição e MCII Estoque pela aba `Por vendedor`, com percentuais ponderados pela receita líquida.
- **Gestão de Cotações:** consolida primeiro as linhas por número da cotação; a conversão é calculada por cliente/semana ou pelo identificador de negociação explicitamente mapeado.
- **Meta Distribuição por Vendedor:** fonte oficial das metas individuais de peso, regiões e metas globais dos cabeçalhos. `Modelo_Metas` complementa metas de faturamento, visitas e carteira sem substituir essas metas de peso.
- **Clientes Inativos:** dimensiona clientes únicos, faixas de inatividade, limites de crédito e reativação no mês; registros `Sem Venda` ficam separados.
- **Visitas e NPS:** conta visitas e avaliações distintas por seus identificadores e usa fallback de região pelas metas e pela base de clientes.

A comparação anual só aparece quando há dados reais importados para os períodos comparados. O painel ainda não persiste consolidações mensais no PostgreSQL nem semeia automaticamente 24 meses de histórico.

## Deploy no Render

O `render.yaml` configura um Web Service Docker ligado à branch `main`, com health check em `/api/health`. Conecte o repositório `thialmeida85/painel_gestao_a_vista` ao Render e crie o serviço usando o Blueprint encontrado no repositório. O Render fornece `PORT`; o servidor escuta em `0.0.0.0`.

Nenhum `.env` precisa ser enviado ao Render para publicar o painel básico. Se habilitar OAuth, banco ou recursos de plataforma, cadastre os segredos em **Environment** no painel Render, não no repositório. A persistência de usuários usa PostgreSQL e `DATABASE_URL`; o banco e as credenciais devem ser provisionados separadamente.

Os dados importados continuam locais ao navegador/dispositivo; publicar no Render não os sincroniza entre TVs ou computadores.
