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

## Deploy no Render

O `render.yaml` configura um Web Service Docker ligado à branch `main`, com health check em `/api/health`. Conecte o repositório `thialmeida85/painel_gestao_a_vista` ao Render e crie o serviço usando o Blueprint encontrado no repositório. O Render fornece `PORT`; o servidor escuta em `0.0.0.0`.

Nenhum `.env` precisa ser enviado ao Render para publicar o painel básico. Se habilitar OAuth, banco ou recursos de plataforma, cadastre os segredos em **Environment** no painel Render, não no repositório. A persistência de usuários usa PostgreSQL e `DATABASE_URL`; o banco e as credenciais devem ser provisionados separadamente.

Os dados importados continuam locais ao navegador/dispositivo; publicar no Render não os sincroniza entre TVs ou computadores.
