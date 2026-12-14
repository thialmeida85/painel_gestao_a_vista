# Progress – painelgestao

- **2026-12-14 (init)**: scaffolded repo, discovered architecture, extracted key modules (routers, trpc, db, commercial sync, client App, package.json, vite.config, drizzle config, schema, env).
- **Completed**: README, projectbrief, productContext, activeContext, systemPatterns, techContext, commercial type definitions, data flow docs. Páginas Admin/History/Ranking*/NotFound presentes; `.env` com `DATABASE_URL` Neon.
- **Remoção de dependências de plataforma (concluída)**:
  - Removidos OAuth/config pública/notificação ao dono/serviços de plataforma de `server/_core` e do client (login externo, debug collector, config pública de runtime, diálogo de login da plataforma, mapa via proxy).
  - `server/_core/index.ts` mantém apenas health/commercial/imports/trpc; `vite.config.ts` sem plugins de plataforma.
  - Auth local por JWT (cookie `painelgestao_session`, `JWT_SECRET`) em `server/_core/sdk.ts`; `auth.logout` limpa o cookie.
  - Corrigido `.env`: `MODE_ENV` → `NODE_ENV`; adicionados `JWT_SECRET` e `PORT`.
- **Pending**:
  - Confirmar variáveis equivalentes no Render.
  - Validar com Node portátil: `pnpm check`, `pnpm test`, `pnpm build`, `pnpm dev`.
- **Next steps**: push para remoto, rodar `pnpm dev` (git já inicializado; HEAD `8229a2d`, working tree com mudanças não commitadas em `client/src/*`, `server/*`, `package.json`).
- **2026-12-14 (audit)**: conferido o Memory Bank contra o código — corrigidas rotas `:page` ausentes, endpoints `/api/tv-settings` e `/api/imports/upload`, descrição do `POST /api/imports`, mount tRPC (somente `/api/trpc`), loop de sync (intervalo de 15 min, não para após a primeira execução), snippet de middleware, versão do React Query (`^5.90.2`) e remoção da menção ao ESLint. Não verificado em runtime: `pnpm check`/`test`/`build`/`dev` (shell indisponível nesta sessão).

---