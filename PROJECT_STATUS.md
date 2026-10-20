# Project Status

**Current phase:** complete. Implementation, regression and browser verification are done.
**Remaining:** the items under *Known limitations* (none of them block the map/supply workflow).

Related documents: [docs/PROJECT_AUDIT.md](docs/PROJECT_AUDIT.md) (baseline audit), [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md),
[docs/SUPPLY_NETWORK.md](docs/SUPPLY_NETWORK.md) (contract, policy, API), [docs/MAP_PROVIDERS.md](docs/MAP_PROVIDERS.md).

## Final verification (exact commands)

| Command | Result |
|---|---|
| `cd backend && cp ../logistics.db /tmp/x.db && DATABASE_URL=sqlite:////tmp/x.db .venv/bin/python -m pytest tests -q` | **61 passed, 8 failed.** The 8 failures are the baseline ones (same tests, same reasons) |
| `pytest tests/test_inventory_contract.py tests/test_supply_workflow.py` | 50 passed |
| Concurrency test (`-k concurrent`) repeated 3× | passed each time |
| `alembic upgrade head` then `alembic downgrade -1` on a fresh SQLite file | both succeed |
| `cd frontend && npm run build` (`tsc -b && vite build`) | passes (pre-existing >500 kB chunk warning) |
| `cd frontend && npx oxlint` | 0 errors, 55 warnings (baseline: 0 errors, 73 warnings). The one remaining warning in a changed file (`only-export-components` in `LogisticsContext.tsx`) is also in the baseline |
| `git status` for `logistics.db`, `backend/logistics.db`, `.env` files | unchanged: every test and browser run used scratch copies |

Baseline before any change: 8 failed / 11 passed, build passes, 73 lint warnings.

## Browser verification (running app: Vite + backend on a scratch DB copy)

All observed in the running app. Desktop 1440×900 unless noted.

1. Initial load: full-size map, 35 base markers with status badges, no selection, no panel, no supply lines, live connection indicator, bell with real unacknowledged count.
2. Base click → panel with live inventory (e.g. Manali fuel 1,008 L usable / 6,042 L target, short 5,034 L); selected ring; no lines.
3. Find nearby supply → Cedar (CSP-03, 46 km) as nearest full supplier for exactly 5,034 L; nearer Alder (1,409.5 L) shown as an alternative, not as fully capable; Birch (all stock protected) ×; one dashed line labelled "5,034 L · 46 km".
4. Alternative (Alder first) → recalculated server-side: 1,409.5 + 3,624.5 L, two lines.
5. Submit → pending approval; nothing reserved (toast + DB check); notification raised.
6. Inventory changed via API → the open proposal shows "Inventory changed… approval will be refused" naming the canteen; Approve disabled; stale lines drawn muted with "Stale ·".
7. Recalculate + submit → the stale pending proposal is superseded; the new one is approved → "Approved · stock reserved"; base row shows "+5,034 L confirmed incoming".
8. Standard, Terrain, Satellite and Hybrid each load real tiles; attribution updates; selection and lines persist across switches.
9. Clear supply view → panel stays open and selected; 0 lines; 0 canteen markers.
10. Search + Enter → flies to the base, selects it, opens the panel.
11. Tawang medical → partial: 64 + 51 = 115 kits, 144 kits remaining (red); stale and inactive canteens marked ineligible.
12. Tawang ammunition → "No eligible supplier", 47 crates unresolved, no lines.
13. Switching to another base while lines are shown → 0 lines, 0 canteens, fresh panel.
14. Uttarkashi rations → 449 + 384.8 + 449 = 1,282.8 kg across three canteens.
15. Close panel → no selection, no dimming, no lines.
16. Collapse sidebar → 60 px rail with an active-item marker; map grows to 1,380 px and tiles re-lay to the new edge.
17. Tablet 768×1024 → panel becomes a bottom sheet; the selected marker stays visible above it.
18. Phone 375×812 → no horizontal scroll; off-canvas navigation; results framed above the sheet.
19. Notification "Show on map" (from the Inventory page) → map selects the base and opens the panel, with no supply lines.
20. Tile failure (simulated `offline` event) → banner with "Switch to Standard"; the switch clears it and keeps the selection.
21. Canteens & proposals page: facility stock, proposal filters, "Map" opens a proposal on the map.
22. Preserved pages render with data: Inventory (charts now populated), Forecasting, Movement plans, Road & fleet network, Scenario simulation, Winter pre-positioning, Analytics.
23. Field commander login → lands on the field view; the map shows only their post; notifications are scoped to it.
24. No new console errors during steps 19–22 after a clean reload. Earlier errors in the log were dev-server hot-reload artefacts and backend restarts.

### Defects found by browser testing and fixed

- CARTO "Standard" tiles (also used by the original app) return an "API KEY REQUIRED" image with HTTP 200 → replaced by Esri World Street Map.
- Opening a base with search + Enter closed the panel immediately (Enter landed on the auto-focused Close button) → focus now goes to the panel heading.
- The keep-in-view nudge interrupted fly-to → skipped while flying.
- Recalculating after a stale pending proposal hit "already pending" → stale pending proposals are now superseded.
- Stale lines looked current; lines were faint on imagery → muted stale styling; white casing.
- Results requested from a lower inventory row rendered off-screen → panel scrolls to them.
- Escape in a popover could also close the panel → popovers stop propagation.
- Bottom sheet hid the selected marker on tablet/phone → pan/fit padding accounts for it.
- `/dos` dropped `dos_p50` etc. (pre-existing) → Inventory charts were empty; schema fixed.
- Analytics demand chart axis was hardcoded to 0–300 (sized for invented data) → auto-scaled dual axes with a correct P10–P90 band.

## Acceptance criteria (§17)

**Product and UX**
- [x] Map-first landing; calm default (no selection, panel, lines or canteens)
- [x] Sidebar collapses/expands, highlights the current section, returns space to the map (verified size)
- [x] Real layers (4 providers verified); failures produce a banner and fallback; disabled-by-config layers explained
- [x] Attribution always visible; provider configuration documented
- [x] Markers clear, keyboard-focusable, labelled; status conveyed by glyph + text, not colour alone
- [x] Inventory only after selection; loading, error (retry), stale, close and change-selection handled
- [x] Selection alone never draws lines; lines only after an explicit search with a valid result
- [x] Clear Supply View keeps the panel; close/switch clears visuals
- [x] Search and notification navigation work
- [x] Responsive behaviour and map resizing verified at 1440, 768 and 375 px

**Business logic and integration**
- [x] One documented inventory contract used by backend, API, UI and tests
- [x] Recommendations come from the backend; the UI renders the response object only
- [x] Filtering by item, unit (with conversion), quantity validity, reservations, protected stock, coordinates, freshness, status and radius
- [x] Nearest fully capable supplier; multi-supplier allocation without over-allocation; remaining shortage shown
- [x] Proposal creation moves nothing; approval reserves atomically with protection against double or concurrent approval
- [x] Stale results and proposals detected, explained and recalculable
- [x] Forecast figures are the existing model outputs with the method named; nothing fabricated
- [x] Existing features reachable and exercised (list above)
- [x] Notifications from real state (proposal, insufficient, stale, critical inventory, stale readings), de-duplicated
- [x] Data labelled synthetic; only fictional canteens added

**Engineering quality**
- [x] Build, type-check, lint and tests run (results above)
- [x] Core logic covered by 50 new tests
- [x] End-to-end flows exercised in the running app
- [x] No new runtime errors observed
- [x] No secrets added; `.env` files untouched; `.env.example` has placeholders only
- [x] No unrelated user changes discarded (fresh clone; only intended files changed)
- [x] Docs and this status file updated

## Known limitations (honest list)

- **8 failing backend tests (pre-existing)**: they and README demo scenes 1–4/6 expect the earlier dataset (`post_alpha`, `edge_kestrel_pass`, `post_delta`). The demo inject buttons on the Road & fleet page target those missing ids, and the Field Commander page text still says "Post Alpha". Not changed here, to avoid rewriting the existing tests and demo story without your decision.
- **Tiles need the internet** and the keyless Esri services are for development/demo use only; production needs a licence or a self-hosted source (`docs/MAP_PROVIDERS.md`). Provider boundaries may differ from official Survey of India boundaries.
- **No routing service**: distances are straight-line and labelled as such.
- **Bases have no reservation field** ("not tracked"); approved movement plans are not counted as incoming (no receipt state).
- **Approval is a demo workflow**: it reserves and, on "Record receipt", moves stock inside this application only.
- **Light theme only**: the old partial dark theme toggle was removed.
- **Security items from the audit are unchanged**: default `SECRET_KEY` fallback, CORS `*`. Demo auto-login is now opt-in (`VITE_DEMO_AUTO_LOGIN`).
- The base readings in the shipped `logistics.db` are dated 2026-10-15; after 2026-10-22 they will show as stale (a warning, not a block) until new counts are recorded or the DB is reseeded.
- No frontend unit/E2E test runner exists in the repo; UI behaviour was verified manually in the browser as listed above.
