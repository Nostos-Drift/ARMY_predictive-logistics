# Project Audit — Predictive Logistics & Forward Supply Chain

Audit performed 2026-10-20 against `main` @ `d51e178` (merge of PR #1, branch `Mahirie`), before any redesign changes.
Every claim below was checked by reading the code or running it; file references are relative to the repository root.

## 1. Architecture and stack

| Layer | What is actually used | Evidence |
|---|---|---|
| Backend | Python 3.11, FastAPI 0.115, SQLAlchemy 2.0, Pydantic v2 | `backend/requirements.txt`, `backend/app/main.py` |
| Persistence | SQLite file `logistics.db` at the repo root by default; PostgreSQL/PostGIS via `DATABASE_URL` (Docker). Tables are created with `Base.metadata.create_all` at startup; one Alembic revision exists for Postgres | `backend/app/core/config.py`, `backend/app/db/session.py`, `backend/alembic/versions/4ba7b7770a51_*.py` |
| ML | XGBoost regressor for fuel (`fuel_pol`) and batteries; rule-based scales for rations, water, medical, ammunition; SHAP explanations for fuel | `backend/app/ml/forecast_models.py` |
| Optimisation | OR-Tools / NetworkX movement-plan generator | `backend/app/optimizer/routing_optimizer.py` |
| Realtime | WebSocket broadcast (`/ws/live`), in-process event bus, MQTT subscriber (degrades when no broker) | `backend/app/realtime/*`, `backend/app/ingest/mqtt_subscriber.py` |
| Jobs | APScheduler: DoS recompute every 5 min, anomaly scan every 10 min | `backend/app/jobs/scheduler.py` |
| Auth | JWT bearer tokens, bcrypt hashes, roles `planner`, `field_commander`, `admin`; `require_role`, `check_location_access` | `backend/app/core/deps.py`, `backend/app/core/security.py` |
| Frontend | React 19, TypeScript 6, Vite 8, Tailwind 4, Leaflet 1.9 + react-leaflet 5, Recharts 3, lucide-react | `frontend/package.json` |
| Frontend state | One React context (`LogisticsContext`) holding session, current tab, selection, map mode, all datasets; polls six endpoints every 6 s | `frontend/src/context/LogisticsContext.tsx` |
| Routing (UI) | No router library; `currentTab` string switch in `App.tsx` | `frontend/src/App.tsx` |
| Tests | pytest (backend only). No frontend test runner; `playwright` is installed as a dev dependency but unused | `backend/tests/*`, `frontend/package.json` |
| Lint | `oxlint` | `frontend/package.json` |

## 2. Entry points and data flow

1. `uvicorn app.main:app` → lifespan waits for the DB, `create_all`, seeds if `locations` is empty, trains forecasters, starts MQTT and the scheduler.
2. Frontend `main.tsx` → `App.tsx` → `LogisticsProvider`. Unauthenticated users see `Login`, which **auto-logs in as `planner`** on mount (`frontend/src/pages/Login.tsx:16-28`).
3. After login the context polls `/locations`, `/dos`, `/routes`, `/vehicles`, `/alerts`, `/analytics/dashboard` every 6 s.
4. The `map` tab renders `Dashboard`: a KPI strip, a ~480 px-high map next to alert/inventory cards, and a row of charts.

## 3. Data model relevant to the redesign (`backend/app/models/models.py`)

- `Location` (`depot`, `forward_post`, `transit_node`), with lat/lng, altitude, strength, storage capacity.
- `SupplyClass` — canonical item ids with a single unit each: `fuel_pol` (litres), `rations` (kg), `water` (litres), `medical` (kits), `ammunition` (crates), `batteries` (units).
- `StockLevel` — append-only quantity readings per location+class; the latest row is "current stock". **No reserved quantity, no target column.**
- `ConsumptionHistory`, `Forecast` (table exists but forecasts are computed on demand, not stored), `Alert` (severity, type, location, ack state), `MovementPlan`/`PlanLeg` (draft → approved/rejected), `AuditLog`, `SystemConfig` (key/value thresholds).
- **Not present:** canteens or any supplier-facility entity, per-facility reservations or protected minimums, transfer proposals.

## 4. Existing forecast and alert behaviour

- Forecast (`forecast_models.py`): per-day P10/P50/P90 for a horizon. Fuel P50 comes from XGBoost; P10/P90 are fixed multipliers of P50 (0.88/1.20), **not** quantile models, despite the README's "XGBoost Quantile Forecast". Other classes are rule-based scales. Each point carries `explanation.method`, which names the method honestly.
- DoS engine (`backend/app/services/dos_engine.py`): `dos_p50 = current_stock / mean 7-day P50`. Required reserve = lead time (by altitude/type, `SystemConfig`) + risk-weighted closure days from adjacent roads. Severity: `CRITICAL` when DoS < reserve (or forward post < 7 d), `WARNING` < 1.25×reserve, `WATCH` < 1.6×reserve. Target-based resupply already exists: `recommended_resupply_qty = (required_reserve_days + 7) × daily_p90 − current_stock`. A full run over 35 locations × 6 classes took **0.77 s** locally.
- Alerts: seeded static alerts plus anomaly-detector alerts (`ANOMALY_LEAK`, dedup by location+type while unacknowledged). Acknowledge is persisted (`POST /alerts/{id}/ack`, audit logged). No automatic shortage alerts from the DoS engine.

## 5. API endpoints (all under `/api/v1`)

`auth/login`, `locations`, `locations/{id}`, `locations/{id}/status`, `stock`, `stock/history`, `stock/manual`, `stock/classes`, `forecast`, `dos`, `dos/{id}`, `alerts`, `alerts/summary`, `alerts/{id}/ack`, `routes`, `routes/graph`, `routes/risk`, `routes/{id}/status`, `vehicles`, `vehicles/{id}/track`, `plan/generate`, `plan`, `plan/{id}`, `plan/{id}/approve|reject`, `PATCH plan/{id}`, `scenario/run|compare`, `scenario`, `prepositioning`, `analytics/dashboard|kpis|forecast-accuracy|anomalies`, `models`, `models/retrain`, `models/{id}/rollback`, `sync/push|pull`, `admin/config`, `admin/users`, `admin/audit`, `demo/inject|reset|status`, `health`, `health/deep`. WebSocket: `/ws/live`, `/api/v1/ws/live`.

## 6. Baseline test, build and lint results (before any change)

| Command | Result |
|---|---|
| `DATABASE_URL=sqlite:///<scratch copy> python -m pytest tests -q` (in `backend/`) | **8 failed, 11 passed** |
| `npm run build` (in `frontend/`) | Passes (one >500 kB chunk warning; three Leaflet image URLs left for runtime) |
| `npx oxlint` (in `frontend/`) | 0 errors, 73 warnings (unused imports, hook dependency warnings) |

All 8 failures are pre-existing and share one cause: commit `de5df40` replaced the seed dataset (`post_alpha`, `edge_kestrel_pass`, `post_delta`) with 7 depots and 28 forward posts, but tests, `demo_service.py` and frontend defaults still use the old ids.

| Failing test | Cause |
|---|---|
| `test_api.py::test_locations_and_status`, `test_forecast_endpoint` | `post_alpha` no longer exists |
| `test_demo_story_e2e.py::test_full_demo_story_e2e` | baseline now has 3 critical items; demo injects target missing ids |
| `test_dos_and_forecasting.py` (2 tests) | `post_alpha`/`edge_kestrel_pass` missing |
| `test_optimizer.py::test_routing_optimizer_and_closure_failover` | targets `post_alpha` → plan has 0 legs |
| `test_rbac_and_sync.py` (2 tests) | `commander_alpha` is now assigned to `post_tawang`, tests expect `post_alpha` |

The tests run against the default DB path and `demo/reset` rewrites data, so running them against the tracked `logistics.db` mutates it. All runs in this audit used a scratch copy.

## 7. Feature-preservation matrix (baseline)

| Feature | Status | Evidence |
|---|---|---|
| Login + role-based landing | **working** (but auto-logs in as planner) | `Login.tsx`, `App.tsx:34-43` |
| Map (COP) | **partially working** | `TacticalMap.tsx`: Leaflet works; layer switch is local state; attribution disabled (`attributionControl={false}`) although Esri/CARTO require it; forward posts are filtered to a hardcoded list; "vulnerable" flags include a hardcoded id list; country labels are hardcoded markers |
| Map layers | **partially working** | Standard (CARTO Voyager), Terrain (Esri World Topo), Satellite (Esri World Imagery) are real tile services; no hybrid; no error handling; no attribution |
| Location quick drawer | **working** | `QuickDetailDrawer.tsx` (DoS rows from `/dos` + `/locations/{id}/status`) |
| Global search (Ctrl+K) | **broken** | `GlobalSearchModal.tsx:47` reads `l.code`, which `/locations` does not return → `TypeError` on first keystroke when locations are loaded |
| Inventory workspace | **working** | `InventoryWorkspace.tsx` (filters, charts, manual stock entry via `POST /stock/manual`) |
| Forecasting workspace | **working** | `ForecastingWorkspace.tsx` → `GET /forecast`, `/analytics/forecast-accuracy`, retrain |
| Supply network (roads, fleet) | **working** | `SupplyNetworkWorkspace.tsx`; road-closure inject button uses the obsolete `edge_kestrel_pass` |
| Movement plans (generate/approve) | **working** | `MovementPlans.tsx`, `plan.py` |
| Scenario simulator | **working** | `ScenarioSimulator.tsx`, `scenario.py` |
| Winter pre-positioning | **working** | `Prepositioning.tsx`, `prepositioning.py` |
| Field commander PWA | **working** for `post_tawang` | `FieldCommanderPWA.tsx` |
| Admin config / audit / model governance | **working** | `AdminConfig.tsx`, `admin.py`, `models.py` |
| Location detail page | **working** | `LocationDetail.tsx` |
| Alerts drawer + bell + acknowledge | **working** | `AlertsDrawer.tsx`, `TopNav.tsx`; count = unacknowledged alerts (real state) |
| Demo injects (road closure / fuel leak / reset) | **broken** with current seed | `demo_service.py` and `LogisticsContext.tsx` default to `post_alpha`, `edge_kestrel_pass`, `post_delta` |
| KPI strip / bottom charts | **mocked in places** | Frontend falls back to invented numbers when the API fails (`TopKpiStrip.tsx`, `BottomDashboardPanels.tsx`, `TacticalDetailPanel.tsx`); backend `/analytics/dashboard` fabricates the 14-day demand curve (Gaussian "surge" around day 7), hardcodes "Snow in 3 posts", and returns fixed percentages for some classes |
| Header clock / system status | **mocked** | `TopNav.tsx` always shows "15 Oct 2026" and "All Systems Operational" |
| Timeline playback | **working** (frontend-only projection) | `MapTimeline.tsx` (not rendered by the current Dashboard) |
| Canteens / supplier facilities | **not present** | — |
| Supply recommendation / proposal workflow | **not present** | — |

## 8. Reusable pieces

- DoS engine target formula (reused as the base's target requirement).
- Forecaster output (`daily_demand_p50/p90`, `explanation.method`).
- `SupplyClass` as the canonical item id + unit registry.
- `require_role`, `check_location_access`, `record_audit`, `AppError` handler, `ws_manager.broadcast`.
- `SystemConfig` for configurable thresholds (Admin page can already edit any key).
- `Alert` table + ack endpoint for notifications.

## 9. Risks, gaps and external dependencies

- **Data sensitivity:** seeded locations use public place names with approximate town-centre coordinates (e.g. Leh, Tawang). They are not installation coordinates, but they are real geography. The redesign adds only fictional canteens with synthetic offsets, and the UI labels the dataset as synthetic.
- **Tiles need the internet.** The README's claim "no external runtime CDN... map tiles run self-contained" is false: all basemaps are public internet tile services. A self-hosted tile URL is the only air-gapped option.
- **Tile terms:** Esri and CARTO require visible attribution; OSM-family servers have fair-use policies that are not suited to production traffic.
- **Security:** `SECRET_KEY` falls back to a hardcoded dev string; CORS allows `*` with credentials; the login page auto-authenticates as planner; `backend/.env` (empty) and `frontend/.env` (localhost URLs only, no secrets) are committed.
- **Timestamps:** SQLite stores naive datetimes; seeded stock readings are dated 2026-10-15, so any freshness rule must tolerate a few days or the whole dataset reads as stale.
- **Performance:** `/locations/{id}/status` recomputes DoS for all 210 location-class pairs to answer a single location.
