# Active Context – runtime state (as of initialization, 2026-12-14)

- **App Router** (`server/routers.ts`): combines `systemRouter` + `auth` router (`auth.me` query returns `ctx.user`; `auth.logout` mutation clears the session cookie and returns `{ success: true }`). Mounted **only** at `/api/trpc` (`server/_core/index.ts:117`); feature routers are still a TODO comment.
- **Trpc setup**: `createTRPCReact<AppRouter>()` → global `trpc` instance; `QueryClientProvider` in client main.tsx.
- **Procedures**:
  - `publicProcedure` – read-only access (no auth required).
  - `protectedProcedure` – requires `ctx.user` (any authenticated user).
  - `adminProcedure` – requires `ctx.user.role === 'admin'`.
- **Session Cookie**: `COOKIE_NAME` (`painelgestao_session`), httpOnly, path "/"; em produção `Secure` + `SameSite=None`, em dev local `SameSite=Lax` (sem Secure). Limpo no logout.
- **Commercial Sync Loop** (`server/_core/index.ts`): `server.listen` fires an initial `syncCommercialSnapshot()` and a `setInterval(COMMERCIAL_SYNC_INTERVAL_MS)` = `15 * 60 * 1000` ms; timer is `unref()`'d. Guard flag `commercialSyncInProgress` makes concurrent runs return `null` → `POST /api/commercial/sync` responds `409`. Each run: `fetchCommercialRows()` + `listCommercialFactsAsRows()` → `mergeFactsIntoRows()` → `buildCommercialSnapshot()` → `saveCurrentCommercialSnapshot()`.
- **Health**: `/api/health` returns `{status:"ok", service:"painelgestao", database: await checkCommercialDatabase()}`.
- **Local Storage Snapshot** (`client/src/lib/dashboard.ts`): `saveStoredSnapshot()` writes `painelgestao:snapshot`; `loadStoredSnapshot()` reads it and falls back to `demoSnapshot` when empty.
- **TODO**: feature routers placeholder em `server/routers.ts` (list, etc.).

---