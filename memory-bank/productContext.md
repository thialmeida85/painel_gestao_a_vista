# Product Context – pages & routes

| Route | Page | Role |
|---|---|---|
| `/` | Home | Executive view (channel cards, KPI, insights) |
| `/ranking/representantes/:page` | RankingRepresentatives | Representative ranking by value |
| `/ranking/representantes` | RankingRepresentatives | All representatives |
| `/ranking/varejo` | RankingRetail | Retail channel |
| `/ranking` | Ranking | General ranking |
| `/historico/share` | HistoryShare | Share history |
| `/historico` | History | Historical data |
| `/admin` | Admin | Painel administrativo (importação/consolidação comercial) |
| `/404` | NotFound | 404 page |

**Data Sources**
- Primary: Google Sheets export (`https://docs.google.com/spreadsheets/d/.../gviz/tq?...`) → `fetchCommercialRows()`.
- Secondary: Neon persisted snapshots (`getCurrentCommercialSnapshot()`).
- Fallback: stored snapshot from `localStorage` key `painelgestao:snapshot` or `demoSnapshot`.

**User Roles**
- Public procedures (`publicProcedure`) accessible without auth.
- Authenticated users get `ctx.user`; role derived from JWT (`ctx.user.role === 'admin'` for adminProcedure).
- Session cookie cleared on logout (`ctx.res.clearCookie(COOKIE_NAME, {...})`).

**API Endpoints (Express)**
- `GET /api/health` – health check (database availability).
- `GET /api/commercial` – current snapshot or demo.
- `POST /api/commercial/sync` – trigger manual sync.
- `GET /api/imports` – list imports.
- `POST /api/imports` – import CSV rowCount.
- `/api/trpc` – rotas tRPC (auth/system).

---