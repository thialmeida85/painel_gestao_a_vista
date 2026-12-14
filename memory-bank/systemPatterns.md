# System Patterns

## Layered Routing
- Client side: `wouter` `<Switch>` with routes for home, ranking, history, admin, etc.
- Server side: Express app mounted at root; routes registered via `router({ system, auth })` and `/api/trpc` middleware.

## Procedure Middleware Chain (tRPC)
```ts
const requireUser = t.middleware(async opts => {
  if (!ctx.user) throw UNAUTHORIZED;
  return next({ ctx: { ...ctx, user: ctx.user } });
});
export const protectedProcedure = t.procedure.use(requireUser);
export const adminProcedure = t.procedure.use(t.middleware(async opts => {
  if (!ctx.user || ctx.user.role !== 'admin') throw FORBIDDEN;
  return next({ ctx: { ...ctx, user: ctx.user } });
}));
```
- Public procedures (`publicProcedure`) are usable without auth.

## Commercial Sync Pattern
- `getPool()` lazily creates pg Pool using `DATABASE_URL`.
- `checkCommercialDatabase()` → `db.query("select 1")`.
- `saveCurrentCommercialSnapshot(snapshot)` → transaction: begin → update `is_current=false` → insert snapshot rows (payload, is_current, captured_at, period_label, source) + insert into `commercial_sellers` and `commercial_regions` from `snapshot.sellers` JSON array.
- Interval `setInterval(..., COMMERCIAL_SYNC_INTERVAL_MS)` runs every 15 min.

## Error Handling
- Express error handler logs `[Server failed: ...]` and exits.
- pg pool emits `error` listener warning idle errors.
- Mutações tRPC retornam resultado tipado (ex.: `auth.logout` → `{ success: true }`).

---