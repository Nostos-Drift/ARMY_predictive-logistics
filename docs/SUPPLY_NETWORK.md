# Connected inventory network: contract, policy and API

Decision support for sourcing a base's shortage from nearby **synthetic** canteens.
Authoritative logic: `backend/app/services/inventory_contract.py` (pure functions),
`supply_network.py` (data gathering + explanation) and `supply_proposals.py` (workflow).

## Inventory contract

All quantities are in the supply class's canonical unit (`SupplyClass.unit`).

```
supplier_transferable = max(0, on_hand − reserved − protected_minimum)
base_usable           = max(0, base_on_hand − base_reserved)
base_shortage         = max(0, base_target − base_usable − confirmed_incoming)
```

| Term | Definition in this project |
|---|---|
| `base_on_hand` | Latest `StockLevel` reading for the base and class |
| `base_reserved` | Not tracked for bases → 0 (shown as "not tracked") |
| `base_target` | Existing Days-of-Supply resupply target: `(required_reserve_days + 7) × 7-day average P90 daily demand`. `required_reserve_days` = lead time + road-closure risk days (`DoSEngine`) |
| `confirmed_incoming` | Sum of this app's **approved** supply proposals to the base that are not yet received. Pending, stale, rejected or cancelled proposals never count. Movement plans are not counted (they have no receipt state) |
| `on_hand / reserved / protected_minimum` (canteen) | `facility_inventory` row, converted to the canonical unit |

Rounding: shortages are rounded **up** and allocations **down** to the unit's precision
(1 decimal for litres/kg; whole numbers for kits, crates, units), so an allocation can never
exceed what a canteen can release.

Data handling:

- **Missing reading** → item status `unknown`; never shown as zero; no recommendation.
- **Negative / NaN / non-numeric** quantities → the row is invalid (`unknown` for bases,
  ineligible for canteens) with the reason shown.
- **Units**: only conversions in `UNIT_CONVERSIONS` are applied (`kilolitres→litres`,
  `tonnes→kg`). Anything else (e.g. `packs` vs `units`) is rejected and explained.
- **Staleness**: readings older than `inventory_stale_after_hours` (SystemConfig, default
  168 h) are stale. Stale canteen rows are ineligible; a stale base reading produces a
  warning but still allows a calculation.
- **Duplicates**: one inventory row per facility+class (unique constraint).
- **Timestamps**: stored as UTC; naive SQLite values are treated as UTC.

## Item status (base panel and map badges)

| Status | Rule |
|---|---|
| Out of stock | A valid reading exists and usable stock is 0 |
| Critical | DoS engine severity `CRITICAL` (DoS below required reserve, or a forward post below the critical threshold) |
| Low stock | Shortage > 0 |
| Sufficient | Shortage = 0 |
| Unknown | No valid reading |

Thresholds come from `SystemConfig` (`dos_critical_threshold`, `dos_warning_threshold`,
`dos_watch_threshold`, lead times), editable in Admin → Config.

## Recommendation policy (deterministic)

1. No shortage → nothing proposed.
2. Candidates: canteens stocking the item. **Eligible** = active, valid coordinates, valid
   quantities, convertible unit, fresh data, within `supply_search_radius_km` (default
   150 km) and transferable > 0. Ineligible candidates are listed with the reason.
3. Sort eligible candidates by straight-line distance, then facility id.
4. If any eligible canteen can cover the whole shortage on its own, propose the **nearest**
   such canteen, for the shortage amount (not its whole stock).
5. Otherwise allocate nearest-first, never more than each canteen's transferable stock,
   stopping when the shortage is covered.
6. If eligible stock is insufficient, allocate all of it and report the remaining shortage.
7. A user-selected alternative ("Use this canteen first") is allocated first; the rest is
   filled nearest-first. This recomputes the proposal; it does not just recolour a marker.

This greedy policy minimises distance step by step; it is a transparent baseline, not a
globally optimal transport plan (the existing OR-Tools movement planner remains the tool
for depot-level routing).

Distances are Haversine great-circle kilometres labelled **straight-line**. No routing
provider is configured.

## Staleness and concurrency

Each recommendation includes `inventory_fingerprint` plus per-component hashes (base
reading, target, confirmed incoming, base location, configuration, and every canteen within
the radius). The UI re-verifies every 8 s and on WebSocket/poll updates; any change marks
the result **stale** with human-readable reasons and offers *Recalculate*.

- Creating a proposal re-runs the recommendation server-side and refuses a stale one (409
  `STALE_RECOMMENDATION`).
- A pending proposal calculated on older inventory is marked `stale` (superseded) when a
  recalculated proposal for the same base and item is submitted.
- Approval re-runs the recommendation; if anything changed the proposal becomes `stale`
  (409 `STALE_PROPOSAL`). Otherwise, in one transaction: conditional status update
  `pending_approval → approved` (a second approval cannot succeed), then per line a
  conditional `UPDATE … SET reserved = reserved + q, version = version + 1 WHERE version = v AND
  on_hand − reserved − protected_minimum ≥ q`. Any failure rolls back everything.
- `Idempotency-Key` (header or body) makes proposal creation safe to retry.

## Proposal lifecycle

```
pending_approval ─approve→ approved ─receive→ received
   │   └─reject→ rejected      └─cancel→ cancelled (reservation released)
   ├─cancel→ cancelled
   └─(inventory changed)→ stale
```

Creating or viewing a proposal never changes stock. Approval reserves canteen stock (on-hand
unchanged). "Record receipt" is an explicit, labelled **demo** action: it deducts the reserved
quantity from the canteens and appends a `StockLevel` reading at the base (`source =
supply_transfer`). Nothing triggers real-world transport. Who created/decided a proposal is the
authenticated username; all transitions are written to the audit log.

Roles: any user with access to the base may request recommendations and create proposals
(field commanders only for their own post); approve, reject, record receipt and edit canteen
stock require planner or admin.

## Notifications

Stored in the existing `alerts` table and shown in the bell panel:

| Type | Severity | When |
|---|---|---|
| `SUPPLY_PROPOSAL` | WATCH | A proposal is awaiting approval (closed by the system when decided) |
| `SUPPLY_INSUFFICIENT` | WARNING | A proposal leaves a remaining shortage |
| `SUPPLY_STALE` | WARNING | A proposal was invalidated by inventory changes |

Each is keyed to its proposal id, so retries do not create duplicates.

## API (`/api/v1/supply`)

| Method & path | Purpose |
|---|---|
| `GET /facilities`, `GET /facilities/{id}` | Canteens with inventory and transferable quantities |
| `PATCH /facilities/{id}/inventory/{class_id}` | Adjust on hand / reserved / protected, or mark counted (planner) |
| `GET /bases/status` | Overall status per base (map badges) |
| `GET /bases/{id}/inventory` | Base panel data: per-item on hand, target, incoming, shortage, status, forecast |
| `POST /recommendations` | Calculate a recommendation (read-only) |
| `POST /recommendations/verify` | Is a recommendation still current? Returns reasons if not |
| `GET /proposals`, `GET /proposals/{id}` | List / read (the single read includes a live staleness check) |
| `POST /proposals` | Create (pending approval) |
| `POST /proposals/{id}/approve | reject | cancel | receive` | Workflow transitions |

Errors use the project's `{error, code, detail}` shape, plus `reasons` or `proposal_id` where
relevant.

## Synthetic data

`backend/app/db/seed_supply.py` creates 15 fictional canteens (`CSP-01`…`CSP-15`, tree names)
placed by bearing and distance from demo bases. Stock for the scenario canteens is sized
relative to the shortage calculated at seed time, so these cases hold:

| Base / item | Expected outcome |
|---|---|
| Manali · fuel | Nearest canteen (Alder) too small, next (Birch) fully protected, Cedar (46 km) covers all → single supplier |
| Uttarkashi · rations | Elm + Fir + Juniper combined → multi-supplier, full |
| Tawang · medical | Larch + Maple → partial, remainder reported; Oak stale, Pine inactive |
| Tawang · ammunition | No canteen stocks it → no eligible supplier |
| Tawang · batteries | Larch records "packs" → unit cannot be converted |
| Uttarkashi · water (Elm) | Recorded in kilolitres → converted |

The seed runs automatically when the backend starts on a database without canteens, and
again on `POST /demo/reset`. Run it manually with `python -m app.db.seed_supply [--reset]`.
