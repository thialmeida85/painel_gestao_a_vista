# Product Context – pages & routes

| Route | Page | Role |
|---|---|---|
| `/` | Home | Executive view (channel cards, KPI, insights) |
| `/ranking/representantes/:page` | RankingRepresentatives | Representative ranking by value (paginated) |
| `/ranking/representantes` | RankingRepresentatives | All representatives |
| `/ranking/varejo/:page` | RankingRetail | Retail channel ranking (paginated) |
| `/ranking/varejo` | RankingRetail | Retail channel |
| `/ranking/:page` | Ranking | General ranking (paginated) |
| `/ranking` | Ranking | General ranking |
| `/historico/share/:page` | HistoryShare | Share history (paginated) |
| `/historico/share` | HistoryShare | Share history |
| `/historico` | History | Historical data |
| `/admin` | Admin | Painel administrativo (importação/consolidação comercial, TV settings) |
| `/404` + catch-all | NotFound | 404 page |

Routes are declared in `client/src/App.tsx` (wouter `Switch`); most specific paths come first. TV screens are designed for a 1920×1080 stage with page rotation (HEAD `8229a2d`).

**Data Sources**
- Primary: Google Sheets export (`https://docs.google.com/spreadsheets/d/${COMMERCIAL_SHEET_ID}/gviz/tq?tqx=out:csv&sheet=BASE_COMERCIAL`, `cache: "no-store"`) → `fetchCommercialRows()` in `server/commercialSync.ts`.
- Merged in: persisted facts from `commercial_facts` via `listCommercialFactsAsRows()` + `mergeFactsIntoRows()` (uploaded spreadsheets; a second sale fact is not double-counted — see `docs/mapa-de-dados.md`).
- Secondary: Neon persisted snapshot payload (`getCurrentCommercialSnapshot()`, table `commercial_snapshots`, `is_current = true`).
- Fallback: `GET /api/commercial` returns `createCommercialDemoSnapshot()` when the DB has no snapshot (`source: "demo"` vs `"neon"`); client fallback is `localStorage` key `painelgestao:snapshot` (`client/src/lib/dashboard.ts`) or its built-in `demoSnapshot`.

**User Roles**
- Public procedures (`publicProcedure`) accessible without auth.
- Authenticated users get `ctx.user`; role derived from JWT (`ctx.user.role === 'admin'` for adminProcedure).
- Session cookie cleared on logout (`ctx.res.clearCookie(COOKIE_NAME, {...})`).

**API Endpoints (Express)**
- `GET /api/health` – health check (database availability).
- `GET /api/commercial` – `{ snapshot, source: "neon" | "demo" }`; current Neon snapshot or demo fallback (503 on read error).
- `POST /api/commercial/sync` – manual sync trigger; `409` if a sync is already running, `503` on failure.
- `GET /api/tv-settings` / `PUT /api/tv-settings` – TV rotation speed + per-screen dwell/pause settings (Neon `app_settings`, key `tv_schedule`); invalid body → `503`.
- `GET /api/imports` – list recorded imports.
- `POST /api/imports/upload` – multipart upload (`file`, max 30 MB): `parseSpreadsheetBuffer()` → `upsertCommercialFacts()` → `recordCommercialImport()` → re-sync; returns accepted/rejected counts + profiles + inserted/updated.
- `POST /api/imports` – JSON metadata validation only (`filename`, `rowCount`, `headers`; required columns enforced) → `recordCommercialImport()`; `400`/`422` on invalid input.
- `/api/trpc` – tRPC routes (`system`, `auth.me`, `auth.logout`); the only mount point.

---