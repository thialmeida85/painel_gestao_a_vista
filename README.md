# Painel de Gestão à Vista

Dashboard comercial de TV (React + Express/tRPC + Drizzle/PostgreSQL-Neon), executado localmente ou no Render com Node portátil.

- `pnpm dev`: servidor de desenvolvimento (honra `PORT`, padrão 3000).
- `pnpm build` / `pnpm start`: build e serve `dist/index.js` e `dist/public/`.
- `pnpm db:migrate`: aplica migrations versionadas. `pnpm db:push`: gera e aplica mudanças de schema.
- `pnpm check` / `pnpm test`: tipos e testes da aplicação.

## Variáveis de ambiente

Copie `.env.example` para `.env` e ajuste:

- `DATABASE_URL` — conexão PostgreSQL/Neon.
- `JWT_SECRET` — segredo de assinatura da sessão local (defina um valor forte em produção).
- `NODE_ENV` — `development` ou `production`.
- `PORT` — porta HTTP (padrão 3000).

## Autenticação

Autenticação local por JWT em cookie httpOnly (`painelgestao_session`). Não há OAuth externo: tokens são emitidos/verificados em `server/_core/sdk.ts` a partir de `JWT_SECRET`; rotas protegidas usam `protectedProcedure`/`adminProcedure` (`role === 'admin'`).
