"""
Connected inventory network: base inventory view, supplier (canteen) candidate
evaluation and supply recommendations.

All arithmetic goes through ``inventory_contract``; this module only gathers
data from the database and explains the result. Generating a recommendation
never writes to the database.
"""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models.models import (
    FacilityInventory, Location, SupplyClass, SupplyFacility, SupplyProposal, SystemConfig,
)
from app.services import inventory_contract as ic
from app.services.dos_engine import dos_engine

DISTANCE_NOTE = (
    "Straight-line (great-circle) distance between coordinates. It is not a road route and does not "
    "confirm that a transport route exists; no routing service is configured."
)
DECISION_SUPPORT_NOTE = (
    "Decision support only. Nothing is reserved or moved until a proposal is created and approved."
)
TARGET_DEFINITION = (
    "Target = (required reserve days + {safety:.0f} safety days) × 7-day average P90 daily demand. "
    "Required reserve = resupply lead time + road-closure risk days (Days-of-Supply engine)."
).format(safety=ic.SAFETY_BUFFER_DAYS)

UNIT_ABBREVIATIONS = {"litres": "L", "kilolitres": "kL"}


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def fmt_qty(value: Optional[float], unit: str) -> str:
    if value is None:
        return "n/a"
    decimals = ic.unit_spec(unit).decimals
    text = f"{value:,.{decimals}f}"
    if decimals and text.endswith(".0"):
        text = text[:-2]
    return f"{text} {UNIT_ABBREVIATIONS.get(unit, unit)}"


def _hash(*parts: Any) -> str:
    raw = json.dumps(parts, sort_keys=True, default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def _iso(ts: Optional[datetime]) -> Optional[str]:
    ts = ic.as_utc(ts)
    return ts.isoformat() if ts else None


# --------------------------------------------------------------------------
# Configuration
# --------------------------------------------------------------------------

def load_config(db: Session) -> Dict[str, float]:
    values = dict(ic.CONFIG_KEYS)
    rows = db.query(SystemConfig).filter(SystemConfig.key.in_(list(ic.CONFIG_KEYS.keys()))).all()
    for row in rows:
        try:
            parsed = float(row.value)
            if parsed > 0:
                values[row.key] = parsed
        except (TypeError, ValueError):
            pass  # invalid config values fall back to the documented default
    return values


# --------------------------------------------------------------------------
# Base inventory
# --------------------------------------------------------------------------

def _confirmed_incoming(db: Session, base_location_id: str, class_ids: Optional[List[str]] = None) -> Dict[str, Tuple[float, List[str]]]:
    query = db.query(SupplyProposal).filter(
        SupplyProposal.base_location_id == base_location_id,
        SupplyProposal.status == "approved",
    )
    if class_ids is not None:
        query = query.filter(SupplyProposal.class_id.in_(class_ids))
    incoming: Dict[str, Tuple[float, List[str]]] = {}
    for p in query.order_by(SupplyProposal.id).all():
        qty, ids = incoming.get(p.class_id, (0.0, []))
        incoming[p.class_id] = (qty + p.total_quantity, ids + [p.id])
    return incoming


def _confirmed_incoming_all(db: Session) -> Dict[Tuple[str, str], float]:
    totals: Dict[Tuple[str, str], float] = {}
    for p in db.query(SupplyProposal).filter(SupplyProposal.status == "approved").all():
        key = (p.base_location_id, p.class_id)
        totals[key] = totals.get(key, 0.0) + p.total_quantity
    return totals


def _pending_ids(db: Session, base_location_id: str) -> Dict[str, str]:
    rows = db.query(SupplyProposal).filter(
        SupplyProposal.base_location_id == base_location_id,
        SupplyProposal.status == "pending_approval",
    ).all()
    return {p.class_id: p.id for p in rows}


def _build_item(row: Dict[str, Any], incoming: float, incoming_ids: List[str], now: datetime, stale_after_hours: float) -> Dict[str, Any]:
    unit = row["unit"]
    has_reading = bool(row.get("has_stock_reading"))
    on_hand = row["current_stock"] if has_reading else None
    problem = ic.quantity_problem(on_hand) if has_reading else "missing"
    valid = problem is None
    usable = ic.base_usable(on_hand) if valid else None
    target = row.get("target_stock")
    shortage = ic.base_shortage(target, usable, incoming, unit) if valid and target is not None else None
    ts = row.get("stock_timestamp")
    ts_dt = datetime.fromisoformat(ts) if ts else None
    stale = ic.is_stale(ts_dt, now, stale_after_hours) if has_reading else None
    status = ic.inventory_status(has_reading and valid, on_hand, shortage, row.get("severity"))
    return {
        "class_id": row["class_id"],
        "class_name": row["class_name"],
        "unit": unit,
        "divisible": ic.unit_spec(unit).divisible,
        "has_reading": has_reading,
        "data_problem": None if valid else problem,
        "on_hand": ic.round_display(on_hand, unit) if valid else None,
        "reserved": None,  # bases do not track reservations
        "reserved_tracked": False,
        "usable": ic.round_display(usable, unit) if usable is not None else None,
        "target": ic.round_display(target, unit) if target is not None else None,
        "target_days": row.get("target_days"),
        "confirmed_incoming": ic.round_display(incoming, unit),
        "confirmed_incoming_proposal_ids": incoming_ids,
        "shortage": shortage,
        "status": status,
        "dos_severity": row.get("severity"),
        "dos_days": row.get("dos_p50") if valid else None,
        "required_reserve_days": row.get("required_reserve_days"),
        "lead_time_days": row.get("lead_time_days"),
        "expected_closure_days": row.get("expected_closure_days"),
        "daily_demand_p50": row.get("daily_demand_p50"),
        "daily_demand_p90": row.get("daily_demand_p90"),
        "forecast_method": row.get("forecast_method"),
        "forecast_horizon_days": row.get("forecast_horizon_days"),
        "dos_explanation": row.get("explanation"),
        "last_updated": _iso(ts_dt),
        "age_hours": round(ic.age_hours(ts_dt, now), 1) if ts_dt else None,
        "freshness": None if stale is None else ("stale" if stale else "fresh"),
        "source": row.get("stock_source"),
    }


def _base_rows(db: Session, location_id: str) -> List[Dict[str, Any]]:
    try:
        return dos_engine.calculate_dos_for_all(db=db, location_ids=[location_id])
    except Exception as exc:  # forecast/model failure must not crash the panel
        raise AppError(
            f"Inventory targets could not be calculated because the forecast service failed ({exc.__class__.__name__}).",
            code="FORECAST_UNAVAILABLE",
            status_code=503,
        )


def get_location_or_404(db: Session, location_id: str) -> Location:
    loc = db.query(Location).filter(Location.id == location_id).first()
    if not loc:
        raise AppError(f"Location {location_id} not found", code="NOT_FOUND", status_code=404)
    return loc


def base_inventory(db: Session, location_id: str, now: Optional[datetime] = None) -> Dict[str, Any]:
    now = now or now_utc()
    loc = get_location_or_404(db, location_id)
    cfg = load_config(db)
    rows = _base_rows(db, location_id)
    incoming = _confirmed_incoming(db, location_id)
    pending = _pending_ids(db, location_id)
    items = []
    for row in rows:
        qty, ids = incoming.get(row["class_id"], (0.0, []))
        item = _build_item(row, qty, ids, now, cfg["inventory_stale_after_hours"])
        item["pending_proposal_id"] = pending.get(row["class_id"])
        items.append(item)

    statuses = [i["status"] for i in items]
    timestamps = [i["last_updated"] for i in items if i["last_updated"]]
    return {
        "location": {
            "id": loc.id,
            "name": loc.name,
            "type": loc.type,
            "latitude": loc.latitude,
            "longitude": loc.longitude,
            "altitude_m": loc.altitude_m,
            "strength": loc.strength,
            "storage_capacity": loc.storage_capacity,
        },
        "data_label": "Synthetic demonstration dataset",
        "overall_status": ic.worst_status(statuses),
        "status_counts": {s: statuses.count(s) for s in ic.STATUS_ORDER if statuses.count(s)},
        "last_updated": max(timestamps) if timestamps else None,
        "any_stale": any(i["freshness"] == "stale" for i in items),
        "stale_after_hours": cfg["inventory_stale_after_hours"],
        "target_definition": TARGET_DEFINITION,
        "status_definitions": ic.STATUS_DEFINITIONS,
        "items": items,
        "calculated_at": now.isoformat(),
    }


def base_statuses_detail(db: Session, location_ids: Optional[List[str]] = None, now: Optional[datetime] = None) -> Dict[str, List[Dict[str, Any]]]:
    """Per-base item list with statuses (same rules as the panel), keyed by location id."""
    now = now or now_utc()
    cfg = load_config(db)
    rows = dos_engine.calculate_dos_for_all(db=db, location_ids=location_ids)
    incoming = _confirmed_incoming_all(db)
    by_loc: Dict[str, List[Dict[str, Any]]] = {}
    for row in rows:
        item = _build_item(row, incoming.get((row["location_id"], row["class_id"]), 0.0), [], now, cfg["inventory_stale_after_hours"])
        by_loc.setdefault(row["location_id"], []).append(item)
    return by_loc


def base_statuses(db: Session, location_ids: Optional[List[str]] = None, now: Optional[datetime] = None) -> List[Dict[str, Any]]:
    """Overall status per base for map markers (same rules as the panel)."""
    by_loc = base_statuses_detail(db, location_ids, now)
    out = []
    for loc_id, items in by_loc.items():
        statuses = [i["status"] for i in items]
        out.append({
            "location_id": loc_id,
            "overall_status": ic.worst_status(statuses),
            "critical_items": [i["class_id"] for i in items if i["status"] in ("critical", "out_of_stock")],
            "low_items": [i["class_id"] for i in items if i["status"] == "low"],
            "unknown_items": [i["class_id"] for i in items if i["status"] == "unknown"],
            "any_stale": any(i["freshness"] == "stale" for i in items),
        })
    return sorted(out, key=lambda r: r["location_id"])


# --------------------------------------------------------------------------
# Supplier candidates
# --------------------------------------------------------------------------

def _evaluate_candidate(
    inv: FacilityInventory,
    facility: SupplyFacility,
    base: Location,
    canonical_unit: str,
    shortage: Optional[float],
    cfg: Dict[str, float],
    now: datetime,
) -> Dict[str, Any]:
    reasons: List[str] = []
    radius = cfg["supply_search_radius_km"]
    stale_after = cfg["inventory_stale_after_hours"]

    has_coords = ic.valid_coordinates(facility.latitude, facility.longitude)
    distance = (
        round(ic.haversine_km(base.latitude, base.longitude, facility.latitude, facility.longitude), 1)
        if has_coords else None
    )
    factor = ic.conversion_factor(inv.unit, canonical_unit)
    problems = {
        name: ic.quantity_problem(val)
        for name, val in (("on-hand", inv.on_hand), ("reserved", inv.reserved), ("protected minimum", inv.protected_minimum))
    }
    bad = [f"{name} is {p}" for name, p in problems.items() if p]

    if facility.status != "active":
        reasons.append(f"Facility is {facility.status}")
    if not has_coords:
        reasons.append("Facility has missing or invalid coordinates")
    if bad:
        reasons.append("Invalid inventory data: " + ", ".join(bad))
    if factor is None:
        reasons.append(f"Recorded in '{inv.unit}', which has no defined conversion to '{canonical_unit}'")

    on_hand = reserved = protected = transferable = None
    if not bad and factor is not None:
        on_hand = inv.on_hand * factor
        reserved = inv.reserved * factor
        protected = inv.protected_minimum * factor
        transferable = ic.round_down(ic.supplier_transferable(on_hand, reserved, protected), canonical_unit)

    stale = ic.is_stale(inv.updated_at, now, stale_after)
    age = ic.age_hours(inv.updated_at, now)
    if stale:
        if age is None:
            reasons.append("Inventory has no update timestamp")
        else:
            reasons.append(f"Inventory data is stale: last updated {age / 24:.1f} days ago (limit {stale_after / 24:.0f} days)")
    if distance is not None and distance > radius:
        reasons.append(f"Outside the {radius:.0f} km search radius")
    if transferable is not None and transferable <= 0:
        reasons.append(
            f"No transferable stock: {fmt_qty(on_hand, canonical_unit)} on hand − "
            f"{fmt_qty(reserved, canonical_unit)} reserved − {fmt_qty(protected, canonical_unit)} protected"
        )

    eligible = not reasons
    return {
        "facility_id": facility.id,
        "code": facility.code,
        "name": facility.name,
        "facility_type": facility.facility_type,
        "latitude": facility.latitude,
        "longitude": facility.longitude,
        "is_synthetic": facility.is_synthetic,
        "distance_km": distance,
        "distance_type": ic.DISTANCE_TYPE,
        "eligible": eligible,
        "reasons": reasons,
        "unit": canonical_unit,
        "recorded_unit": inv.unit,
        "conversion_factor": factor,
        "on_hand": ic.round_display(on_hand, canonical_unit) if on_hand is not None else None,
        "reserved": ic.round_display(reserved, canonical_unit) if reserved is not None else None,
        "protected_minimum": ic.round_display(protected, canonical_unit) if protected is not None else None,
        "transferable": transferable,
        "can_cover_full_shortage": bool(eligible and shortage and transferable is not None and transferable >= shortage),
        "last_updated": _iso(inv.updated_at),
        "freshness": "stale" if stale else "fresh",
        "facility_inventory_id": inv.id,
        "facility_inventory_version": inv.version,
        "_fingerprint": _hash(
            facility.status, facility.latitude, facility.longitude, inv.id, inv.version,
            inv.on_hand, inv.reserved, inv.protected_minimum, inv.unit, _iso(inv.updated_at), eligible,
        ),
    }


MAX_BEYOND_RADIUS = 2  # nearest out-of-radius facilities listed for context; the rest are only counted


def evaluate_candidates(db: Session, base: Location, sc: SupplyClass, shortage: Optional[float], cfg: Dict[str, float], now: datetime) -> Tuple[List[Dict[str, Any]], int, int]:
    """Returns (candidates within radius + nearest few beyond it, facilities without the item, further facilities omitted)."""
    rows = (
        db.query(FacilityInventory, SupplyFacility)
        .join(SupplyFacility, FacilityInventory.facility_id == SupplyFacility.id)
        .filter(FacilityInventory.class_id == sc.id)
        .all()
    )
    candidates = [_evaluate_candidate(inv, fac, base, sc.unit, shortage, cfg, now) for inv, fac in rows]
    candidates.sort(key=lambda c: (c["distance_km"] if c["distance_km"] is not None else float("inf"), c["facility_id"]))
    total_facilities = db.query(SupplyFacility).count()
    without_item = total_facilities - len({c["facility_id"] for c in candidates})
    radius = cfg["supply_search_radius_km"]
    inside = [c for c in candidates if c["distance_km"] is None or c["distance_km"] <= radius]
    beyond = [c for c in candidates if c["distance_km"] is not None and c["distance_km"] > radius]
    return inside + beyond[:MAX_BEYOND_RADIUS], without_item, max(0, len(beyond) - MAX_BEYOND_RADIUS)


# --------------------------------------------------------------------------
# Recommendation
# --------------------------------------------------------------------------

def _fingerprint(item: Dict[str, Any], base: Location, candidates: List[Dict[str, Any]], cfg: Dict[str, float], reading_id: Optional[str]) -> Tuple[str, Dict[str, str]]:
    components = {
        "base_stock": _hash(reading_id, item["on_hand"], item["last_updated"]),
        "target": _hash(item["target"]),
        "incoming": _hash(item["confirmed_incoming"], item["confirmed_incoming_proposal_ids"]),
        "base_location": _hash(base.latitude, base.longitude, base.strength),
        "config": _hash(cfg["supply_search_radius_km"], cfg["inventory_stale_after_hours"]),
    }
    for c in candidates:
        # facilities beyond the radius cannot affect the result unless the radius (in "config") changes
        if c["distance_km"] is None or c["distance_km"] <= cfg["supply_search_radius_km"]:
            components[f"facility:{c['facility_id']}"] = c["_fingerprint"]
    fingerprint = _hash(components) + _hash(sorted(components))
    return fingerprint, components


COMPONENT_REASONS = {
    "base_stock": "The base's stock reading changed",
    "target": "The base's target requirement changed (forecast or road-risk update)",
    "incoming": "Confirmed incoming supply for this base changed",
    "base_location": "The base's location or strength changed",
    "config": "Search radius or data-freshness settings changed",
}


def diff_components(old: Optional[Dict[str, str]], new: Dict[str, str], names: Dict[str, str]) -> List[str]:
    if not old:
        return ["Inventory data changed since this result was calculated"]
    reasons = []
    for key in sorted(set(old) | set(new)):
        if old.get(key) == new.get(key):
            continue
        if key.startswith("facility:"):
            fid = key.split(":", 1)[1]
            label = names.get(fid, fid)
            if key not in new:
                reasons.append(f"{label} no longer stocks this item")
            elif key not in old:
                reasons.append(f"{label} now stocks this item")
            else:
                reasons.append(f"{label} inventory, reservation or status changed")
        else:
            reasons.append(COMPONENT_REASONS.get(key, f"{key} changed"))
    return reasons


def _explain(result: ic.AllocationResult, item: Dict[str, Any], candidates: List[Dict[str, Any]], by_id: Dict[str, Dict[str, Any]], cfg: Dict[str, float], preferred_id: Optional[str]) -> Tuple[str, List[str]]:
    unit = item["unit"]
    lines = []
    if item["target"] is not None and item["usable"] is not None:
        lines.append(
            f"Shortage {fmt_qty(result.shortage, unit)} = target {fmt_qty(item['target'], unit)} "
            f"({item['target_days']} days × P90 demand {fmt_qty(item['daily_demand_p90'], unit)}/day) − usable "
            f"{fmt_qty(item['usable'], unit)} − confirmed incoming {fmt_qty(item['confirmed_incoming'], unit)}."
        )
    eligible = [c for c in candidates if c["eligible"]]
    chosen = [by_id[a.facility_id] for a in result.allocations]

    if result.strategy == ic.STRATEGY_NO_SHORTAGE:
        summary = "Usable stock plus confirmed incoming already meets the target, so no supply is proposed."
    elif result.strategy == ic.STRATEGY_NONE_ELIGIBLE:
        summary = (
            f"No eligible canteen within {cfg['supply_search_radius_km']:.0f} km has transferable "
            f"{item['class_name']}; the full shortage of {fmt_qty(result.shortage, unit)} remains unresolved."
        )
    elif result.strategy == ic.STRATEGY_SINGLE:
        first = chosen[0]
        summary = (
            f"{first['name']} ({first['distance_km']} km) is the nearest eligible canteen that can cover the "
            f"full shortage of {fmt_qty(result.shortage, unit)} on its own."
        )
        nearer = [c for c in eligible if c["distance_km"] < first["distance_km"] and not c["can_cover_full_shortage"]]
        if nearer:
            lines.append(
                "Closer eligible canteens cannot cover it alone: "
                + "; ".join(f"{c['name']} ({c['distance_km']} km, {fmt_qty(c['transferable'], unit)} transferable)" for c in nearer)
                + "."
            )
    elif result.strategy == ic.STRATEGY_MULTI:
        summary = (
            f"No single eligible canteen can cover {fmt_qty(result.shortage, unit)}, so {len(chosen)} canteen"
            f"{'s are' if len(chosen) != 1 else ' is'} combined in order of distance."
        )
    else:
        pref = by_id[preferred_id]
        summary = (
            f"{pref['name']} was selected to supply first ({fmt_qty(result.allocations[0].quantity, unit)}); "
            + ("it covers the full shortage." if len(result.allocations) == 1 and result.outcome == "full"
               else "any remainder is filled by the nearest other eligible canteens.")
        )

    if result.outcome == "partial":
        lines.append(
            f"All eligible transferable stock ({fmt_qty(result.total_quantity, unit)}) is allocated; "
            f"{fmt_qty(result.remaining_shortage, unit)} is still unresolved and needs another source."
        )
    if not candidates:
        lines.append(f"No canteen in the network stocks {item['class_name']}.")
    radius = cfg["supply_search_radius_km"]
    excluded = [c for c in candidates if not c["eligible"] and (c["distance_km"] is None or c["distance_km"] <= radius)]
    if excluded:
        lines.append(
            "Excluded: " + "; ".join(f"{c['name']} — {c['reasons'][0][0].lower() + c['reasons'][0][1:]}" for c in excluded[:6])
            + ("; …" if len(excluded) > 6 else "") + "."
        )
    return summary, [summary] + lines


def _line_rationale(idx: int, alloc: ic.Allocation, result: ic.AllocationResult, unit: str, remaining_before: float) -> str:
    if result.strategy == ic.STRATEGY_SINGLE:
        n = len(result.full_capable_ids)
        lead = "The only eligible canteen" if n == 1 else f"Nearest of {n} eligible canteens"
        return (
            f"{lead} able to cover the full shortage. Supplies the "
            f"shortage ({fmt_qty(alloc.quantity, unit)}), not its whole transferable stock ({fmt_qty(alloc.transferable, unit)})."
        )
    prefix = "Selected by you as the first supplier. " if result.strategy == ic.STRATEGY_PREFERRED and idx == 0 else ""
    if alloc.quantity >= alloc.transferable:
        return prefix + f"Takes all {fmt_qty(alloc.quantity, unit)} it can transfer."
    return prefix + (
        f"Takes {fmt_qty(alloc.quantity, unit)} of {fmt_qty(alloc.transferable, unit)} transferable to close the "
        f"remaining {fmt_qty(remaining_before, unit)}."
    )


def recommend(
    db: Session,
    base_location_id: str,
    class_id: str,
    preferred_facility_id: Optional[str] = None,
    now: Optional[datetime] = None,
) -> Dict[str, Any]:
    now = now or now_utc()
    base = get_location_or_404(db, base_location_id)
    sc = db.query(SupplyClass).filter(SupplyClass.id == class_id).first()
    if not sc:
        raise AppError(f"Supply class {class_id} not found", code="NOT_FOUND", status_code=404)
    if not ic.valid_coordinates(base.latitude, base.longitude):
        raise AppError(f"{base.name} has no valid coordinates, so proximity cannot be calculated", code="INVALID_COORDINATES", status_code=422)

    cfg = load_config(db)
    rows = [r for r in _base_rows(db, base.id) if r["class_id"] == class_id]
    if not rows:
        raise AppError(f"No inventory calculation is available for {sc.name} at {base.name}", code="NOT_FOUND", status_code=404)
    qty, ids = _confirmed_incoming(db, base.id, [class_id]).get(class_id, (0.0, []))
    item = _build_item(rows[0], qty, ids, now, cfg["inventory_stale_after_hours"])
    if item["status"] == "unknown" or item["shortage"] is None:
        raise AppError(
            f"{sc.name} at {base.name} has no valid stock reading, so a shortage cannot be calculated. "
            "Record a stock count first.",
            code="UNKNOWN_INVENTORY",
            status_code=422,
        )

    candidates, without_item, further = evaluate_candidates(db, base, sc, item["shortage"], cfg, now)
    by_id = {c["facility_id"]: c for c in candidates}
    if preferred_facility_id is not None:
        pref = by_id.get(preferred_facility_id)
        if pref is None:
            raise AppError(f"Facility {preferred_facility_id} does not stock {sc.name}", code="INELIGIBLE_SUPPLIER", status_code=422)
        if not pref["eligible"]:
            raise AppError(f"{pref['name']} is not eligible: {'; '.join(pref['reasons'])}", code="INELIGIBLE_SUPPLIER", status_code=422)

    eligible = [
        ic.Candidate(facility_id=c["facility_id"], distance_km=c["distance_km"], transferable=c["transferable"])
        for c in candidates if c["eligible"]
    ]
    result = ic.allocate(item["shortage"], eligible, sc.unit, preferred_facility_id)
    if result.outcome == "no_shortage":
        preferred_facility_id = None

    recommended = []
    remaining = result.shortage
    for idx, alloc in enumerate(result.allocations):
        c = by_id[alloc.facility_id]
        factor = c["conversion_factor"] or 1.0
        recommended.append({
            "sequence": idx,
            "facility_id": c["facility_id"],
            "code": c["code"],
            "name": c["name"],
            "latitude": c["latitude"],
            "longitude": c["longitude"],
            "quantity": alloc.quantity,
            "unit": sc.unit,
            "facility_quantity": alloc.quantity / factor,
            "facility_unit": c["recorded_unit"],
            "distance_km": alloc.distance_km,
            "distance_type": ic.DISTANCE_TYPE,
            "transferable": alloc.transferable,
            "covers_full_shortage": alloc.covers_full_shortage,
            "rationale": _line_rationale(idx, alloc, result, sc.unit, remaining),
            "facility_inventory_id": c["facility_inventory_id"],
            "facility_inventory_version": c["facility_inventory_version"],
        })
        remaining = ic.round_display(remaining - alloc.quantity, sc.unit)

    chosen_ids = {a.facility_id for a in result.allocations}
    for c in candidates:
        c["role"] = "recommended" if c["facility_id"] in chosen_ids else ("alternative" if c["eligible"] else "ineligible")

    summary, explanation = _explain(result, item, candidates, by_id, cfg, preferred_facility_id)
    fingerprint, components = _fingerprint(item, base, candidates, cfg, rows[0].get("stock_reading_id"))
    pending = db.query(SupplyProposal).filter(
        SupplyProposal.base_location_id == base.id,
        SupplyProposal.class_id == class_id,
        SupplyProposal.status == "pending_approval",
    ).first()

    return {
        "base": {"id": base.id, "name": base.name, "type": base.type, "latitude": base.latitude, "longitude": base.longitude},
        "item": {"class_id": sc.id, "class_name": sc.name, "unit": sc.unit, "divisible": ic.unit_spec(sc.unit).divisible},
        "calculation": {
            "on_hand": item["on_hand"],
            "reserved": None,
            "reserved_tracked": False,
            "usable": item["usable"],
            "target": item["target"],
            "target_days": item["target_days"],
            "daily_demand_p90": item["daily_demand_p90"],
            "target_definition": TARGET_DEFINITION,
            "confirmed_incoming": item["confirmed_incoming"],
            "confirmed_incoming_proposal_ids": item["confirmed_incoming_proposal_ids"],
            "shortage": result.shortage if result.outcome != "no_shortage" else 0.0,
            "formula": "shortage = max(0, target − usable − confirmed incoming)",
            "status": item["status"],
            "forecast_method": item["forecast_method"],
        },
        "base_data": {
            "last_updated": item["last_updated"],
            "freshness": item["freshness"],
            "age_hours": item["age_hours"],
            "source": item["source"],
            "warning": (
                f"The base's stock reading is {item['age_hours'] / 24:.1f} days old; verify the count before acting."
                if item["freshness"] == "stale" else None
            ),
        },
        "strategy": result.strategy,
        "strategy_description": ic.STRATEGY_DESCRIPTIONS[result.strategy],
        "outcome": result.outcome,
        "preferred_facility_id": preferred_facility_id,
        "recommended": recommended,
        "total_proposed": result.total_quantity,
        "remaining_shortage": result.remaining_shortage,
        "candidates": [{k: v for k, v in c.items() if not k.startswith("_")} for c in candidates],
        "facilities_without_item": without_item,
        "further_facilities_omitted": further,
        "search_radius_km": cfg["supply_search_radius_km"],
        "stale_after_hours": cfg["inventory_stale_after_hours"],
        "distance_type": ic.DISTANCE_TYPE,
        "distance_note": DISTANCE_NOTE,
        "summary": summary,
        "explanation": explanation,
        "decision_support_note": DECISION_SUPPORT_NOTE,
        "is_synthetic_data": True,
        # a pending proposal calculated on the same inventory blocks a duplicate; one calculated on older
        # inventory is stale and is superseded when a new proposal is submitted
        "existing_pending_proposal_id": pending.id if pending and pending.inventory_fingerprint == fingerprint else None,
        "stale_pending_proposal_id": pending.id if pending and pending.inventory_fingerprint != fingerprint else None,
        "calculated_at": now.isoformat(),
        "inventory_fingerprint": fingerprint,
        "fingerprint_components": components,
    }


def facility_names(db: Session) -> Dict[str, str]:
    return {f.id: f.name for f in db.query(SupplyFacility).all()}


def verify_recommendation(db: Session, base_location_id: str, class_id: str, fingerprint: str, components: Optional[Dict[str, str]]) -> Dict[str, Any]:
    now = now_utc()
    try:
        current = recommend(db, base_location_id, class_id, None, now)
    except AppError as exc:
        return {"is_current": False, "reasons": [exc.message], "checked_at": now.isoformat(), "current_fingerprint": None}
    is_current = current["inventory_fingerprint"] == fingerprint
    reasons = [] if is_current else diff_components(components, current["fingerprint_components"], facility_names(db))
    return {
        "is_current": is_current,
        "reasons": reasons,
        "checked_at": now.isoformat(),
        "current_fingerprint": current["inventory_fingerprint"],
    }
