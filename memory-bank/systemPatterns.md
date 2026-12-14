# System Patterns

## Layered Routing
- Client side: `wouter` `<Switch>` with routes for home, ranking, history, admin, etc.
- Server side: Express app mounted at root; routes registered via `router({ system, auth })` and `/api/trpc` middleware.

## Procedure Middleware Chain (tRPC)
```ts
// server/_core/trpc.ts (simplified; errors are TRPCError with shared messages)
const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  return next({ ctx: { ...ctx, user: ctx.user } });
});
export const protectedProcedure = t.procedure.use(requireUser);
export const adminProcedure = t.procedure.use(
  t.middleware(async opts => {
    const { ctx, next } = opts;
    if (!ctx.user || ctx.user.role !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }
    return next({ ctx: { ...ctx, user: ctx.user } });
  }),
);
```
`ctx.user` comes from `createContext` (`server/_core/context.ts`): local JWT verified by `sdk.authenticateRequest()` (`server/_core/sdk.ts`, HS256 via `jose`, `JWT_SECRET`); any auth error downgrades to `null` so public procedures still work.
- Public procedures (`publicProcedure`) are usable without auth.

## Commercial Sync Pattern
- `getPool()` lazily creates pg Pool using `DATABASE_URL`.
- `checkCommercialDatabase()` → `db.query("select 1")`.
- `saveCurrentCommercialSnapshot(snapshot)` (`server/commercialDb.ts`) → transaction: `begin` → `update commercial_snapshots set is_current = false` → `insert … (payload, is_current, captured_at, period_label, source='spreadsheet') returning id` → insert into `commercial_sellers` and `commercial_regions` via `jsonb_array_elements($2::jsonb)` over `snapshot.sellers`/`snapshot.regions` → `commit` (`rollback` on error). The snapshot JSONB `payload` is the source of truth read back by `getCurrentCommercialSnapshot()`.
- Interval `setInterval(..., COMMERCIAL_SYNC_INTERVAL_MS)` (`15 * 60 * 1000` ms, in `server/_core/index.ts`) runs every 15 min plus once at startup; a `commercialSyncInProgress` guard flag prevents overlap (concurrent manual sync → `409`).
- Facts pipeline: uploads land in `commercial_facts` (`FACTS_DDL`, `dedup_key` primary key, upsert on conflict) via `upsertCommercialFacts()`; `listCommercialFactsAsRows()` feeds them into `mergeFactsIntoRows()` so they are not double-counted. TV rotation settings use `app_settings` (key `tv_schedule`) with the same lazy `create table if not exists` pattern.

## Error Handling
- HTTP server `error` event logs `Server failed: <message>` and exits (`server.on("error", …)` in `server/_core/index.ts`); route handlers catch their own errors and return `503` JSON.
- pg pool emits `error` listener warning idle errors.
- Mutações tRPC retornam resultado tipado (ex.: `auth.logout` → `{ success: true }`).

---