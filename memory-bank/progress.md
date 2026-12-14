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
- **Next steps**: inicializar git, push para remoto, rodar `pnpm dev`.

---