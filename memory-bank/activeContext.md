# Active Context – runtime state (as of initialization, 2026-12-14)

- **App Router** (`server/routers.ts`): combines `systemRouter` + `auth` router (me query, logout mutation). Registered under `/api/trpc` and `/`.
- **Trpc setup**: `createTRPCReact<AppRouter>()` → global `trpc` instance; `QueryClientProvider` in client main.tsx.
- **Procedures**:
  - `publicProcedure` – read-only access (no auth required).
  - `protectedProcedure` – requires `ctx.user` (any authenticated user).
  - `adminProcedure` – requires `ctx.user.role === 'admin'`.
- **Session Cookie**: `COOKIE_NAME` (`painelgestao_session`), httpOnly, path "/"; em produção `Secure` + `SameSite=None`, em dev local `SameSite=Lax` (sem Secure). Limpo no logout.
- **Commercial Sync Loop**: starts `startServer()` → runs `syncCommercialSnapshot()` every 15 min (900 000 ms). Stops after first completion.
- **Health**: `/api/health` returns `{status:"ok", service:"painelgestao", database: await checkCommercialDatabase()}`.
- **Local Storage Snapshot**: `window.localStorage.setItem("painelgestao:snapshot", JSON.stringify(snapshot))`; loaded on startup via `dashboard.ts`.
- **TODO**: feature routers placeholder em `server/routers.ts` (list, etc.).

---