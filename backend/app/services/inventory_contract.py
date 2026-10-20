"""
Inventory calculation contract shared by the base-inventory API, the supply
recommendation engine, the proposal workflow and the tests.

Definitions (all quantities in the supply class's canonical unit):

    supplier_transferable = max(0, on_hand - reserved - protected_minimum)
    base_usable           = max(0, base_on_hand - base_reserved)
    base_shortage         = max(0, base_target - base_usable - confirmed_incoming)

* ``base_target`` is the existing Days-of-Supply resupply target:
  ``(required_reserve_days + 7 safety days) x daily_demand_p90`` (see
  ``DoSEngine``). Bases do not track reservations, so ``base_reserved`` is 0.
* ``confirmed_incoming`` only counts approved (stock-reserved) supply proposals
  that have not been received. Pending or draft proposals never count.
* Shortages are rounded *up* and allocations *down* to the unit's precision, so
  a proposal can never take more than a supplier can release.

Nothing in this module touches the database.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, List, Optional, Sequence, Tuple

EARTH_RADIUS_KM = 6371.0088
DISTANCE_TYPE = "straight_line"
SAFETY_BUFFER_DAYS = 7.0  # mirrors DoSEngine's resupply target

# Defaults; each can be overridden through SystemConfig (Admin > Config).
DEFAULT_STALE_AFTER_HOURS = 168.0
DEFAULT_SEARCH_RADIUS_KM = 150.0
CONFIG_KEYS = {
    "inventory_stale_after_hours": DEFAULT_STALE_AFTER_HOURS,
    "supply_search_radius_km": DEFAULT_SEARCH_RADIUS_KM,
}


# --------------------------------------------------------------------------
# Units
# --------------------------------------------------------------------------

@dataclass(frozen=True)
class UnitSpec:
    divisible: bool
    decimals: int  # precision used when rounding quantities of this unit


UNIT_SPECS: Dict[str, UnitSpec] = {
    "litres": UnitSpec(divisible=True, decimals=1),
    "kg": UnitSpec(divisible=True, decimals=1),
    "kits": UnitSpec(divisible=False, decimals=0),
    "crates": UnitSpec(divisible=False, decimals=0),
    "units": UnitSpec(divisible=False, decimals=0),
}

# (from_unit, to_unit) -> multiplier. Only conversions listed here are allowed;
# anything else is rejected rather than guessed.
UNIT_CONVERSIONS: Dict[Tuple[str, str], float] = {
    ("kilolitres", "litres"): 1000.0,
    ("tonnes", "kg"): 1000.0,
}


def unit_spec(unit: str) -> UnitSpec:
    return UNIT_SPECS.get(unit, UnitSpec(divisible=True, decimals=1))


def conversion_factor(from_unit: str, to_unit: str) -> Optional[float]:
    """Multiplier converting ``from_unit`` into ``to_unit``; None if unknown."""
    if from_unit == to_unit:
        return 1.0
    if (from_unit, to_unit) in UNIT_CONVERSIONS:
        return UNIT_CONVERSIONS[(from_unit, to_unit)]
    if (to_unit, from_unit) in UNIT_CONVERSIONS:
        return 1.0 / UNIT_CONVERSIONS[(to_unit, from_unit)]
    return None


def round_down(value: float, unit: str) -> float:
    d = unit_spec(unit).decimals
    scale = 10 ** d
    return math.floor(value * scale + 1e-9) / scale


def round_up(value: float, unit: str) -> float:
    d = unit_spec(unit).decimals
    scale = 10 ** d
    return math.ceil(value * scale - 1e-9) / scale


def round_display(value: float, unit: str) -> float:
    return round(value, unit_spec(unit).decimals)


# --------------------------------------------------------------------------
# Quantity validation and core formulas
# --------------------------------------------------------------------------

def quantity_problem(value) -> Optional[str]:
    """Return a reason if ``value`` is not a usable non-negative quantity."""
    if value is None:
        return "missing"
    try:
        v = float(value)
    except (TypeError, ValueError):
        return "not a number"
    if math.isnan(v) or math.isinf(v):
        return "not a finite number"
    if v < 0:
        return "negative"
    return None


def supplier_transferable(on_hand: float, reserved: float, protected_minimum: float) -> float:
    return max(0.0, on_hand - reserved - protected_minimum)


def base_usable(on_hand: float, reserved: float = 0.0) -> float:
    return max(0.0, on_hand - reserved)


def base_shortage(target: float, usable: float, confirmed_incoming: float, unit: str) -> float:
    raw = max(0.0, target - usable - confirmed_incoming)
    return round_up(raw, unit) if raw > 0 else 0.0


# --------------------------------------------------------------------------
# Status and freshness
# --------------------------------------------------------------------------

STATUS_ORDER = ["out_of_stock", "critical", "low", "unknown", "sufficient"]
STATUS_DEFINITIONS = {
    "sufficient": "Usable stock plus confirmed incoming meets the target.",
    "low": "Usable stock plus confirmed incoming is below the target.",
    "critical": "Days of supply is below the required reserve (lead time + road-closure risk), "
                "or below the critical threshold for a forward post.",
    "out_of_stock": "A current stock reading exists and usable stock is zero.",
    "unknown": "No valid stock reading exists for this item.",
}


def inventory_status(
    has_reading: bool,
    on_hand: Optional[float],
    shortage: Optional[float],
    dos_severity: Optional[str],
) -> str:
    if not has_reading or quantity_problem(on_hand) is not None:
        return "unknown"
    if base_usable(on_hand) <= 0:
        return "out_of_stock"
    if dos_severity == "CRITICAL":
        return "critical"
    if shortage is not None and shortage > 0:
        return "low"
    return "sufficient"


def worst_status(statuses: Sequence[str]) -> str:
    if not statuses:
        return "unknown"
    return min(statuses, key=lambda s: STATUS_ORDER.index(s) if s in STATUS_ORDER else len(STATUS_ORDER))


def as_utc(ts: Optional[datetime]) -> Optional[datetime]:
    """SQLite returns naive datetimes; the app writes UTC, so treat naive as UTC."""
    if ts is None:
        return None
    return ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)


def age_hours(ts: Optional[datetime], now: datetime) -> Optional[float]:
    ts = as_utc(ts)
    if ts is None:
        return None
    return max(0.0, (now - ts).total_seconds() / 3600.0)


def is_stale(ts: Optional[datetime], now: datetime, stale_after_hours: float) -> bool:
    age = age_hours(ts, now)
    return age is None or age > stale_after_hours


# --------------------------------------------------------------------------
# Geography
# --------------------------------------------------------------------------

def valid_coordinates(lat, lon) -> bool:
    try:
        lat_f, lon_f = float(lat), float(lon)
    except (TypeError, ValueError):
        return False
    if math.isnan(lat_f) or math.isnan(lon_f):
        return False
    return -90.0 <= lat_f <= 90.0 and -180.0 <= lon_f <= 180.0


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle (straight-line) distance; not a road distance."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi = p2 - p1
    dlmb = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlmb / 2) ** 2
    return 2 * EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


# --------------------------------------------------------------------------
# Allocation policy
# --------------------------------------------------------------------------

STRATEGY_NO_SHORTAGE = "no_shortage"
STRATEGY_NONE_ELIGIBLE = "no_eligible_supplier"
STRATEGY_SINGLE = "nearest_full_single_supplier"
STRATEGY_MULTI = "nearest_first_multi_supplier"
STRATEGY_PREFERRED = "preferred_supplier_first"

STRATEGY_DESCRIPTIONS = {
    STRATEGY_NO_SHORTAGE: "No shortage against the target, so no supply is proposed.",
    STRATEGY_NONE_ELIGIBLE: "No eligible supplier has transferable stock of this item.",
    STRATEGY_SINGLE: "Nearest eligible supplier that can cover the whole shortage on its own.",
    STRATEGY_MULTI: "No single supplier can cover the shortage; eligible suppliers are used in order of "
                    "increasing straight-line distance until the shortage is covered or stock runs out.",
    STRATEGY_PREFERRED: "The user-selected supplier is used first; any remainder is filled nearest-first.",
}


@dataclass(frozen=True)
class Candidate:
    facility_id: str
    distance_km: float
    transferable: float  # canonical unit, already validated


@dataclass
class Allocation:
    facility_id: str
    quantity: float
    distance_km: float
    transferable: float
    covers_full_shortage: bool


@dataclass
class AllocationResult:
    strategy: str
    outcome: str  # "no_shortage", "unavailable", "full", "partial"
    shortage: float
    allocations: List[Allocation] = field(default_factory=list)
    total_quantity: float = 0.0
    remaining_shortage: float = 0.0
    full_capable_ids: List[str] = field(default_factory=list)


def sort_candidates(candidates: Sequence[Candidate]) -> List[Candidate]:
    """Deterministic order: distance, then facility id."""
    return sorted(candidates, key=lambda c: (round(c.distance_km, 6), c.facility_id))


def allocate(
    shortage: float,
    candidates: Sequence[Candidate],
    unit: str,
    preferred_facility_id: Optional[str] = None,
) -> AllocationResult:
    """
    Apply the recommendation policy to *eligible* candidates.

    Raises ValueError if ``preferred_facility_id`` is not among the candidates
    (callers must check eligibility first and explain why).
    """
    if shortage <= 0:
        return AllocationResult(strategy=STRATEGY_NO_SHORTAGE, outcome="no_shortage", shortage=0.0)

    ordered = [c for c in sort_candidates(candidates) if round_down(c.transferable, unit) > 0]
    full_capable = [c for c in ordered if round_down(c.transferable, unit) >= shortage]
    result = AllocationResult(
        strategy=STRATEGY_NONE_ELIGIBLE,
        outcome="unavailable",
        shortage=shortage,
        remaining_shortage=shortage,
        full_capable_ids=[c.facility_id for c in full_capable],
    )
    if not ordered:
        return result

    if preferred_facility_id is not None:
        preferred = next((c for c in ordered if c.facility_id == preferred_facility_id), None)
        if preferred is None:
            raise ValueError(f"Preferred facility {preferred_facility_id} is not an eligible supplier")
        sequence = [preferred] + [c for c in ordered if c.facility_id != preferred_facility_id]
        result.strategy = STRATEGY_PREFERRED
    elif full_capable:
        sequence = [full_capable[0]]
        result.strategy = STRATEGY_SINGLE
    else:
        sequence = ordered
        result.strategy = STRATEGY_MULTI

    remaining = shortage
    for c in sequence:
        if remaining <= 0:
            break
        take = round_down(min(round_down(c.transferable, unit), remaining), unit)
        if take <= 0:
            continue
        result.allocations.append(Allocation(
            facility_id=c.facility_id,
            quantity=take,
            distance_km=c.distance_km,
            transferable=round_down(c.transferable, unit),
            covers_full_shortage=c.facility_id in result.full_capable_ids,
        ))
        remaining = round_display(remaining - take, unit)

    result.total_quantity = round_display(sum(a.quantity for a in result.allocations), unit)
    result.remaining_shortage = max(0.0, round_display(shortage - result.total_quantity, unit))
    result.outcome = "full" if result.remaining_shortage <= 0 else "partial"
    return result
