# Project Brief – painelgestao

**Type:** React SPA (Vite) + Express REST API + tRPC server + Drizzle ORM (PostgreSQL/Neon)

**Goal:** Provide a Portuguese-language commercial dashboard ("Painel de Gestão à Vista") for a TV sales operation. It shows, per channel (Retail / Wholesale), total value sold, volume (toneladas), margins, average price, target %, plus monthly/yearly aggregates and regional consumption.

**Key Features**
- Pull raw rows from a Google Sheet (`BASE_COMERCIAL`, sheet id `12h0nbn7HACJO1koLsS-Ch1dOTCc21w_7ZsLRU73eH8M`).
- Parse CSV → normalize channels (`varejo`/`atacado`), seller types, regions.
- Build `CommercialSnapshot` (updatedAt, period, summaries, sellers, monthly, regions).
- Persist snapshots in Neon DB tables: `commercial_snapshots`, `commercial_sellers`, `commercial_regions`.
- Sync every 15 min (`COMMERCIAL_SYNC_INTERVAL_MS = 15 * 60 * 1000` ms); manual `/api/commercial/sync` also supported.
- Fall back to `createCommercialDemoSnapshot()` when no real sheet data.
- Expose via `/api/health`, `/api/commercial`, `/api/commercial/sync`, `/api/tv-settings`, `/api/imports`, `/api/imports/upload`, `/api/trpc`.

**Tech Stack**
- Frontend: React 19, Vite 7, Tailwind CSS 4, Radix UI components, framer‑motion, sonner Toaster, wouter routing.
- Backend: Express 4.22, tRPC (v11) + `@trpc/client`, JWT via `jose`, cookie de sessão local (`painelgestao_session`, httpOnly; Secure+SameSite=None em produção, Lax em dev).
- Database: Drizzle ORM + pg (PostgreSQL/Neon); Drizzle schema in `drizzle/schema.ts` covers only `users`/`user_role`; commercial tables are managed by raw SQL in `server/commercialDb.ts`.
- Utilities: superjson serialization, zod validation, date-fns, pnpm 10.

**Build / Run**
- Dev: `pnpm dev` (tsx watch server/_core/index.ts)
- Build: `pnpm build` (vite build && esbuild bundle)
- Test: `pnpm test` (vitest run)
- Format: `pnpm format` (prettier)
- Migrations: `pnpm db:migrate`, `pnpm db:push`

---