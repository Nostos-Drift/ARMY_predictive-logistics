"""
Synthetic canteen / supply-facility seed for the connected inventory network.

Every facility here is fictional: names are invented, and coordinates are
generated as offsets (bearing + distance) from the demo dataset's base points.
They are not real installations.

Scenario stock is sized relative to the shortage the application calculates at
seed time, so the demonstration cases hold regardless of the day's forecast:

* Manali fuel        — nearest canteen is too small, next is fully protected,
                       a farther one covers the whole shortage (single supplier).
* Uttarkashi rations — no single canteen suffices; three are combined.
* Tawang medical     — all eligible stock is too little; a remainder is reported.
* Tawang ammunition  — no canteen stocks it (no eligible supplier).
* Also exercised: stale data, an inactive facility, a known unit conversion
  (kilolitres → litres) and an unknown one (packs → units).

Run standalone: ``python -m app.db.seed_supply [--reset]``.
"""
from __future__ import annotations

import math
import sys
from datetime import timedelta
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.db.base import Base
from app.models.models import (
    Alert, FacilityInventory, Location, SupplyClass, SupplyFacility, SupplyProposal, SupplyProposalLine,
    SystemConfig,
)
from app.services import inventory_contract as ic
from app.services.dos_engine import dos_engine
from app.services.supply_network import now_utc

CONFIG_DESCRIPTIONS = {
    "inventory_stale_after_hours": "Inventory readings older than this many hours are treated as stale",
    "supply_search_radius_km": "Straight-line radius (km) searched for nearby canteen supply",
}

# Inventory spec: (class_id, kind, a, reserved, protected, extra)
#   kind "frac": on_hand = a × anchor shortage + reserved + protected   (transferable = a × shortage)
#   kind "abs":  on_hand = a
# extra: {"unit": recorded unit, "stale_days": age of the reading}
Spec = Tuple[str, str, float, float, float, dict]

FACILITIES: List[dict] = [
    {"id": "csp_alder", "code": "CSP-01", "name": "Alder Canteen Supply Point", "anchor": "post_manali", "bearing": 200, "km": 12,
     "inventory": [("fuel_pol", "frac", 0.28, 400, 1200, {}), ("rations", "abs", 2500, 200, 500, {}),
                   ("water", "abs", 6000, 0, 1000, {}), ("batteries", "abs", 300, 20, 50, {})]},
    {"id": "csp_birch", "code": "CSP-02", "name": "Birch Canteen Supply Point", "anchor": "post_manali", "bearing": 320, "km": 27,
     "inventory": [("fuel_pol", "abs", 2600, 0, 2600, {}), ("medical", "abs", 120, 0, 40, {}),
                   ("rations", "abs", 1800, 300, 600, {})]},
    {"id": "csp_cedar", "code": "CSP-03", "name": "Cedar Canteen Supply Point", "anchor": "post_manali", "bearing": 140, "km": 46,
     "inventory": [("fuel_pol", "frac", 1.4, 600, 2000, {}), ("water", "abs", 9000, 500, 1500, {}),
                   ("batteries", "abs", 400, 0, 80, {})]},
    {"id": "csp_deodar", "code": "CSP-04", "name": "Deodar Canteen Supply Point", "anchor": "post_manali", "bearing": 30, "km": 68,
     "inventory": [("fuel_pol", "abs", 12000, 0, 2000, {"stale_days": 12}), ("rations", "abs", 3000, 0, 500, {"stale_days": 12})]},

    {"id": "csp_elm", "code": "CSP-05", "name": "Elm Canteen Supply Point", "anchor": "post_uttarkashi", "bearing": 60, "km": 9,
     "inventory": [("rations", "frac", 0.35, 150, 300, {}), ("water", "abs", 6.5, 0.5, 1.0, {"unit": "kilolitres"}),
                   ("medical", "abs", 90, 10, 30, {})]},
    {"id": "csp_fir", "code": "CSP-06", "name": "Fir Canteen Supply Point", "anchor": "post_uttarkashi", "bearing": 250, "km": 23,
     "inventory": [("rations", "frac", 0.30, 0, 250, {}), ("fuel_pol", "abs", 3000, 200, 800, {})]},
    {"id": "csp_juniper", "code": "CSP-07", "name": "Juniper Canteen Supply Point", "anchor": "post_uttarkashi", "bearing": 170, "km": 39,
     "inventory": [("rations", "frac", 0.55, 100, 400, {}), ("water", "abs", 5000, 0, 1000, {})]},

    {"id": "csp_larch", "code": "CSP-08", "name": "Larch Canteen Supply Point", "anchor": "post_tawang", "bearing": 100, "km": 8,
     "inventory": [("medical", "frac", 0.25, 10, 20, {}), ("water", "frac", 0.6, 200, 800, {}),
                   ("batteries", "abs", 60, 0, 10, {"unit": "packs"})]},
    {"id": "csp_maple", "code": "CSP-09", "name": "Maple Canteen Supply Point", "anchor": "post_tawang", "bearing": 220, "km": 24,
     "inventory": [("medical", "frac", 0.20, 5, 15, {}), ("water", "frac", 0.7, 0, 600, {}),
                   ("fuel_pol", "frac", 1.3, 500, 1500, {}), ("rations", "abs", 2000, 0, 400, {})]},
    {"id": "csp_oak", "code": "CSP-10", "name": "Oak Canteen Supply Point", "anchor": "post_tawang", "bearing": 300, "km": 58,
     "inventory": [("medical", "abs", 500, 0, 50, {"stale_days": 10}), ("fuel_pol", "abs", 5000, 0, 1000, {"stale_days": 10})]},
    {"id": "csp_pine", "code": "CSP-11", "name": "Pine Canteen Supply Point", "anchor": "post_tawang", "bearing": 160, "km": 35,
     "status": "inactive", "notes": "Closed for refurbishment (synthetic scenario)",
     "inventory": [("medical", "abs", 300, 0, 0, {}), ("water", "abs", 8000, 0, 0, {})]},

    {"id": "csp_rowan", "code": "CSP-12", "name": "Rowan Canteen Supply Point", "anchor": "post_leh", "bearing": 280, "km": 14,
     "inventory": [("fuel_pol", "abs", 9000, 500, 2000, {}), ("rations", "abs", 3000, 0, 600, {}),
                   ("water", "abs", 10000, 0, 2000, {}), ("batteries", "abs", 500, 0, 100, {}),
                   ("medical", "abs", 150, 0, 40, {})]},
    {"id": "csp_spruce", "code": "CSP-13", "name": "Spruce Canteen Supply Point", "anchor": "depot_srinagar", "bearing": 90, "km": 11,
     "inventory": [("rations", "abs", 4000, 0, 800, {}), ("water", "abs", 12000, 0, 2000, {}),
                   ("medical", "abs", 200, 0, 50, {})]},
    {"id": "csp_teak", "code": "CSP-14", "name": "Teak Canteen Supply Point", "anchor": "depot_guwahati", "bearing": 225, "km": 10,
     "inventory": [("rations", "abs", 3500, 0, 700, {}), ("water", "abs", 10000, 0, 2000, {}),
                   ("medical", "abs", 180, 0, 40, {}), ("fuel_pol", "abs", 6000, 0, 1500, {})]},
    {"id": "csp_willow", "code": "CSP-15", "name": "Willow Canteen Supply Point", "anchor": "post_joshimath", "bearing": 310, "km": 13,
     "inventory": [("rations", "abs", 900, 0, 300, {}), ("water", "abs", 4000, 0, 800, {}),
                   ("fuel_pol", "abs", 2500, 0, 600, {}), ("batteries", "abs", 250, 0, 50, {})]},
]


def destination_point(lat: float, lon: float, bearing_deg: float, distance_km: float) -> Tuple[float, float]:
    """Point reached travelling ``distance_km`` from (lat, lon) on ``bearing_deg`` (great circle)."""
    d = distance_km / ic.EARTH_RADIUS_KM
    b = math.radians(bearing_deg)
    p1, l1 = math.radians(lat), math.radians(lon)
    p2 = math.asin(math.sin(p1) * math.cos(d) + math.cos(p1) * math.sin(d) * math.cos(b))
    l2 = l1 + math.atan2(math.sin(b) * math.sin(d) * math.cos(p1), math.cos(d) - math.sin(p1) * math.sin(p2))
    return round(math.degrees(p2), 5), round((math.degrees(l2) + 540) % 360 - 180, 5)


def ensure_config(db: Session) -> None:
    existing = {c.key for c in db.query(SystemConfig).filter(SystemConfig.key.in_(list(ic.CONFIG_KEYS))).all()}
    for key, default in ic.CONFIG_KEYS.items():
        if key not in existing:
            db.add(SystemConfig(key=key, value=str(default), description=CONFIG_DESCRIPTIONS[key]))
    db.commit()


def clear_supply_network(db: Session) -> None:
    db.query(SupplyProposalLine).delete(synchronize_session=False)
    db.query(SupplyProposal).delete(synchronize_session=False)
    db.query(FacilityInventory).delete(synchronize_session=False)
    db.query(SupplyFacility).delete(synchronize_session=False)
    db.query(Alert).filter(Alert.type.in_(["SUPPLY_PROPOSAL", "SUPPLY_INSUFFICIENT", "SUPPLY_STALE"])).delete(synchronize_session=False)
    db.commit()


def _anchor_shortages(db: Session, anchor_ids: List[str]) -> Dict[Tuple[str, str], Tuple[float, float]]:
    """(location, class) -> (shortage vs target, daily P50 demand), from the live DoS engine."""
    rows = dos_engine.calculate_dos_for_all(db=db, location_ids=anchor_ids)
    out = {}
    for r in rows:
        shortage = max(0.0, r.get("target_stock", 0.0) - r["current_stock"])
        out[(r["location_id"], r["class_id"])] = (shortage, r["daily_demand_p50"])
    return out


SUPPLY_TABLES = [SupplyFacility.__table__, FacilityInventory.__table__, SupplyProposal.__table__, SupplyProposalLine.__table__]


def ensure_tables(db: Session) -> None:
    """Create the supply tables if missing (databases created before this feature existed)."""
    Base.metadata.create_all(bind=db.get_bind(), tables=SUPPLY_TABLES, checkfirst=True)


def seed_supply_network(db: Session, reset: bool = False) -> Dict[str, int]:
    ensure_tables(db)
    if reset:
        clear_supply_network(db)
    elif db.query(SupplyFacility).first():
        ensure_config(db)
        return {"facilities": 0, "inventory_rows": 0}

    ensure_config(db)
    anchors = {f["anchor"] for f in FACILITIES}
    locations = {l.id: l for l in db.query(Location).filter(Location.id.in_(anchors)).all()}
    shortages = _anchor_shortages(db, list(locations))
    now = now_utc()
    n_rows = 0
    n_fac = 0

    for idx, spec in enumerate(FACILITIES):
        anchor = locations.get(spec["anchor"])
        if anchor is None:
            continue  # dataset without this base: skip its synthetic canteen
        lat, lon = destination_point(anchor.latitude, anchor.longitude, spec["bearing"], spec["km"])
        facility = SupplyFacility(
            id=spec["id"], code=spec["code"], name=spec["name"], facility_type="canteen",
            latitude=lat, longitude=lon, status=spec.get("status", "active"),
            is_synthetic=True, data_source="synthetic_seed", notes=spec.get("notes"),
        )
        db.add(facility)
        n_fac += 1
        for class_id, kind, a, reserved, protected, extra in spec["inventory"]:
            unit = extra.get("unit")
            if kind == "frac":
                shortage, daily = shortages.get((anchor.id, class_id), (0.0, 0.0))
                basis = shortage if shortage > 0 else 5 * daily  # keep sizes sane if the base is healthy today
                on_hand = a * basis + reserved + protected
            else:
                on_hand = a
            sc = db.query(SupplyClass).filter(SupplyClass.id == class_id).first()
            if sc is None:
                continue
            canonical = sc.unit
            unit = unit or canonical
            if not ic.unit_spec(canonical).divisible and unit == canonical:
                on_hand = math.floor(on_hand)
            else:
                on_hand = round(on_hand, 1 if unit == canonical else 3)
            age = timedelta(days=extra["stale_days"]) if "stale_days" in extra else timedelta(hours=2 + (idx * 3) % 20)
            db.add(FacilityInventory(
                facility_id=spec["id"], class_id=class_id, on_hand=on_hand, reserved=reserved,
                protected_minimum=protected, unit=unit, updated_at=now - age, version=1,
            ))
            n_rows += 1
    db.commit()
    return {"facilities": n_fac, "inventory_rows": n_rows}


if __name__ == "__main__":
    from app.db.session import SessionLocal, engine
    from app.ml.forecast_models import forecaster

    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    try:
        forecaster.train_models(session)
        summary = seed_supply_network(session, reset="--reset" in sys.argv)
        print(f"[SeedSupply] {summary['facilities']} synthetic facilities, {summary['inventory_rows']} inventory rows")
    finally:
        session.close()
