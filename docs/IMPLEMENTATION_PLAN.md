# Implementation Plan — Map-first redesign and canteen supply workflow

Based on `docs/PROJECT_AUDIT.md`. This plan is updated as evidence changes it.

## Decisions

1. **Keep the stack.** FastAPI + SQLAlchemy + SQLite/Postgres on the backend; React + Leaflet/react-leaflet + Tailwind on the frontend. No second map library, no router library, no new state library.
2. **Canteens are a new entity, not a new `Location.type`.** `DoSEngine`, the optimizer, dashboards and the inventory workspace all iterate every `Location`; adding canteens there would change existing results. New tables:
   - `supply_facilities` (synthetic canteens: id, name, code, lat/lng, status, is_synthetic, data_source, updated_at)
   - `facility_inventory` (facility_id, class_id → `SupplyClass`, on_hand, reserved, protected_minimum, unit, updated_at, version)
   - `supply_proposals` / `supply_proposal_lines` (proposal lifecycle and per-facility allocations)
   Tables are created by `create_all` on startup; an Alembic revision is added for Postgres.
3. **Base inventory semantics reuse the DoS engine.** For a base (any `Location`) and class:
   - `on_hand` = latest `StockLevel.quantity`; `reserved` = 0 (bases do not track reservations — reported as "not tracked").
   - `target` = `(required_reserve_days + 7) × daily_demand_p90`, the formula already behind `recommended_resupply_qty`.
   - `confirmed_incoming` = quantities on this app's **approved** (reserved, not yet received) supply proposals to the base. Draft or pending proposals never count. Movement plans are not counted because they have no receipt/closure state.
   - `shortage = max(0, target − max(0, on_hand − reserved) − confirmed_incoming)`, rounded up for indivisible units.
   - Supplier `transferable = max(0, on_hand − reserved − protected_minimum)`.
4. **One documented contract module** (`backend/app/services/inventory_contract.py`) holds the formulas, unit registry/conversions, divisibility, status thresholds and Haversine. The recommendation engine, the base-inventory API and tests all use it.
5. **Status labels** (derived, not styled ad hoc): `unknown` (no reading / invalid), `out_of_stock` (usable ≤ 0), `critical` (DoS severity CRITICAL), `low` (shortage > 0), `sufficient` (shortage = 0). Freshness is reported separately (`fresh`/`stale`) using `SystemConfig.inventory_stale_after_hours` (default 168 h, because the shipped DB is several days old).
6. **Recommendation policy** — deterministic and testable:
   no shortage → no proposal; else nearest eligible supplier that covers the full shortage; else greedy nearest-first multi-supplier allocation; report remaining shortage. A `preferred_facility_id` puts the chosen alternative first and fills the rest nearest-first. Sort key `(distance_km, facility_id)`. Eligibility: matching class, known unit conversion, valid coordinates, active facility, fresh data, transferable > 0, within `supply_search_radius_km` (default 150 km). Distances are Haversine, labelled "straight-line"; no routing provider is integrated.
7. **Staleness** — every recommendation carries an `inventory_fingerprint` (hash of the base reading, target, incoming, and every candidate facility row's version/quantities). The UI polls a freshness endpoint while a result is shown. Proposal creation and approval re-verify server-side and return `409` with reasons when stale.
8. **Approval** — planner/admin only. One transaction: conditional status transition `pending_approval → approved` (prevents double approval), then per-line conditional `UPDATE facility_inventory SET reserved = reserved + q, version = version + 1 WHERE … AND on_hand − reserved − protected_minimum ≥ q`. Any failure rolls back and marks the proposal `stale`. Approval never changes `on_hand`; "Record receipt" (explicit, labelled demo action) moves stock. All transitions are audit-logged and broadcast on the WebSocket.
9. **Alerts** — reuse the `Alert` table: `SUPPLY_PROPOSAL` (awaiting approval; auto-closed by the system when decided), `SUPPLY_INSUFFICIENT` (proposal leaves a remaining shortage), `SUPPLY_STALE` (approval rejected as stale). Identity is the proposal id, so there are no duplicates.
10. **Frontend map state** — a single reducer in `LogisticsContext` replaces `selectedLocationId` + `isQuickDrawerOpen`: `idle → base → supply_loading → supply_result | supply_error`, with proposal state attached to the result. Request ids discard out-of-order responses; `AbortController` cancels in-flight requests on base change. `selectedLocationId`/`flyToLocation` stay as derived values/actions so every other page keeps working.
11. **Map layers** — `standard` (CARTO Voyager), `terrain` (Esri World Topo), `satellite` (Esri World Imagery), `hybrid` (Esri World Imagery + Esri boundaries & places labels). URLs/attribution overridable with `VITE_MAP_*` env vars (for a self-hosted or keyed provider). Attribution always visible. Tile-error detection marks a layer unavailable and offers a fallback.
12. **Preserve features** — the old dashboard (KPI strip, alert/inventory cards, charts) moves to an "Analytics" view; every other page stays reachable from the sidebar. Fabricated frontend fallbacks are replaced with honest "unavailable" states.

## Changes made during implementation (evidence-driven)

- **Standard layer** moved from CARTO Voyager to Esri World Street Map: CARTO's keyless endpoint now serves an "API KEY REQUIRED" image with HTTP 200 (observed in the browser).
- **Inventory notifications** (`INVENTORY_CRITICAL`, `INVENTORY_STALE`) were added to the plan's alert set (`backend/app/services/inventory_alerts.py`), run at startup and in the 5-minute job.
- **Stale pending proposals** are superseded when a recalculated proposal is submitted (found in browser testing).
- **Pre-existing data bugs fixed along the way**: the `/dos` schema dropped `dos_p50` (Inventory charts were empty), and `/analytics/dashboard` fabricated values that are now computed.
- The old dashboard moved to an **Analytics** view; the replaced `GlobalSearchModal` (broken) and `QuickDetailDrawer` were removed in favour of the header search and base panel.

## Phases and gates

| Phase | Deliverable | Gate |
|---|---|---|
| 1 Audit | `PROJECT_AUDIT.md`, baseline results | done |
| 2 Contracts | `inventory_contract.py`, models, schemas | done: 33 unit tests |
| 3 Backend services | base inventory, recommendation engine, proposals, canteen seed | done: 17 workflow tests |
| 4 Map shell | full-viewport map, sidebar, header, search, layer control, markers | done (browser) |
| 5 Base panel | inventory panel with real data + forecast | done (browser) |
| 6 Supply UI | find supply, results, lines, alternatives, clear, proposal/approval | done (browser) |
| 7 Alerts & dynamics | alert linking, stale detection, analytics honesty fixes | done (browser + tests) |
| 8 Regression & docs | build, lint, pytest, browser pass at 3 widths, README/RUN/status | done: see `PROJECT_STATUS.md` |
