"""Unit tests for the inventory calculation contract and the allocation policy (no database)."""
import math
from datetime import datetime, timedelta, timezone

import pytest

from app.services import inventory_contract as ic
from app.services.inventory_contract import Candidate, allocate


# ---------------------------------------------------------------- formulas

def test_supplier_transferable_excludes_reserved_and_protected():
    assert ic.supplier_transferable(1000, 200, 300) == 500
    assert ic.supplier_transferable(1000, 600, 600) == 0  # never negative
    assert ic.supplier_transferable(0, 0, 0) == 0


def test_base_usable_and_shortage():
    assert ic.base_usable(800, 0) == 800
    assert ic.base_usable(100, 150) == 0
    # stock below target
    assert ic.base_shortage(target=1000, usable=600, confirmed_incoming=0, unit="litres") == 400
    # confirmed incoming reduces the shortage
    assert ic.base_shortage(target=1000, usable=600, confirmed_incoming=250, unit="litres") == 150
    # usable stock meets target -> no shortage
    assert ic.base_shortage(target=1000, usable=1000, confirmed_incoming=0, unit="litres") == 0
    assert ic.base_shortage(target=1000, usable=1500, confirmed_incoming=0, unit="litres") == 0


def test_shortage_rounds_up_for_indivisible_units():
    assert ic.base_shortage(target=10.2, usable=0, confirmed_incoming=0, unit="kits") == 11
    assert ic.base_shortage(target=10.04, usable=0, confirmed_incoming=0, unit="litres") == 10.1


@pytest.mark.parametrize("value,problem", [
    (None, "missing"), ("abc", "not a number"), (float("nan"), "not a finite number"),
    (float("inf"), "not a finite number"), (-5, "negative"), (0, None), (12.5, None),
])
def test_quantity_validation(value, problem):
    assert ic.quantity_problem(value) == problem


def test_unit_conversion_known_and_unknown():
    assert ic.conversion_factor("litres", "litres") == 1.0
    assert ic.conversion_factor("kilolitres", "litres") == 1000.0
    assert ic.conversion_factor("litres", "kilolitres") == pytest.approx(0.001)
    assert ic.conversion_factor("packs", "units") is None
    assert ic.conversion_factor("kg", "litres") is None


def test_status_logic_distinguishes_zero_from_unknown():
    assert ic.inventory_status(False, None, None, None) == "unknown"
    assert ic.inventory_status(True, -3, None, "OK") == "unknown"  # invalid reading is not "zero"
    assert ic.inventory_status(True, 0, 100, "CRITICAL") == "out_of_stock"
    assert ic.inventory_status(True, 50, 100, "CRITICAL") == "critical"
    assert ic.inventory_status(True, 50, 100, "WARNING") == "low"
    assert ic.inventory_status(True, 500, 0, "WATCH") == "sufficient"
    assert ic.worst_status(["sufficient", "low", "critical"]) == "critical"
    assert ic.worst_status([]) == "unknown"


def test_staleness_handles_naive_timestamps():
    now = datetime(2026, 10, 20, 12, tzinfo=timezone.utc)
    naive_recent = datetime(2026, 10, 19, 12)  # SQLite returns naive UTC
    assert not ic.is_stale(naive_recent, now, 48)
    assert ic.is_stale(now - timedelta(hours=49), now, 48)
    assert ic.is_stale(None, now, 48)


# ---------------------------------------------------------------- geography

def test_haversine_known_values():
    assert ic.haversine_km(0, 0, 0, 0) == 0
    # one degree of latitude ~ 111.2 km
    assert ic.haversine_km(0, 0, 1, 0) == pytest.approx(111.19, abs=0.05)
    # one degree of longitude at the equator ~ 111.2 km
    assert ic.haversine_km(0, 0, 0, 1) == pytest.approx(111.19, abs=0.05)
    # symmetric
    assert ic.haversine_km(30, 78, 31, 79) == pytest.approx(ic.haversine_km(31, 79, 30, 78))
    # antipodal points: half the circumference
    assert ic.haversine_km(0, 0, 0, 180) == pytest.approx(math.pi * ic.EARTH_RADIUS_KM, rel=1e-6)


@pytest.mark.parametrize("lat,lon,ok", [
    (30, 78, True), (90, 180, True), (-90, -180, True), (91, 0, False), (0, 181, False),
    (None, 10, False), ("x", 10, False), (float("nan"), 10, False),
])
def test_coordinate_validation(lat, lon, ok):
    assert ic.valid_coordinates(lat, lon) is ok


# ---------------------------------------------------------------- allocation policy

def c(fid, km, qty):
    return Candidate(facility_id=fid, distance_km=km, transferable=qty)


def test_no_shortage_proposes_nothing():
    r = allocate(0, [c("a", 5, 100)], "litres")
    assert r.outcome == "no_shortage" and r.allocations == [] and r.strategy == ic.STRATEGY_NO_SHORTAGE


def test_no_eligible_supplier():
    r = allocate(50, [], "litres")
    assert r.outcome == "unavailable" and r.remaining_shortage == 50


def test_nearest_full_capable_supplier_is_chosen_when_nearest_is_insufficient():
    r = allocate(100, [c("near", 5, 40), c("mid", 10, 150), c("far", 20, 500)], "litres")
    assert r.strategy == ic.STRATEGY_SINGLE
    assert [(a.facility_id, a.quantity) for a in r.allocations] == [("mid", 100)]
    assert r.outcome == "full" and r.remaining_shortage == 0
    assert r.full_capable_ids == ["mid", "far"]


def test_single_supplier_proposes_shortage_not_entire_stock():
    r = allocate(100, [c("a", 5, 1000)], "litres")
    assert r.allocations[0].quantity == 100


def test_multi_supplier_greedy_allocation():
    # prompt example: deficit 100, transferable 30, 40, 50 by increasing distance -> 30 + 40 + 30
    r = allocate(100, [c("c", 30, 50), c("a", 10, 30), c("b", 20, 40)], "units")
    assert r.strategy == ic.STRATEGY_MULTI
    assert [(a.facility_id, a.quantity) for a in r.allocations] == [("a", 30), ("b", 40), ("c", 30)]
    assert r.total_quantity == 100 and r.remaining_shortage == 0 and r.outcome == "full"


def test_aggregate_insufficiency_reports_remaining_shortage():
    r = allocate(100, [c("a", 10, 30), c("b", 20, 40), c("c", 30, 15)], "units")
    assert r.total_quantity == 85 and r.remaining_shortage == 15 and r.outcome == "partial"


def test_never_over_allocates_or_allocates_zero():
    r = allocate(1000, [c("a", 1, 0), c("b", 2, 0.04), c("c", 3, 12.36)], "litres")
    # 0 and sub-precision stock are skipped; 12.36 is floored to 12.3
    assert [(a.facility_id, a.quantity) for a in r.allocations] == [("c", 12.3)]
    for a in r.allocations:
        assert 0 < a.quantity <= a.transferable


def test_indivisible_units_allocate_whole_numbers():
    r = allocate(10, [c("a", 1, 3.7), c("b", 2, 9.9)], "kits")
    assert [(a.facility_id, a.quantity) for a in r.allocations] == [("a", 3), ("b", 7)]


def test_deterministic_tie_break_by_facility_id():
    r = allocate(50, [c("zeta", 10, 30), c("alpha", 10, 30)], "units")
    assert [a.facility_id for a in r.allocations] == ["alpha", "zeta"]


def test_preferred_supplier_first_then_nearest():
    r = allocate(100, [c("near", 5, 60), c("pref", 30, 70), c("mid", 10, 80)], "units", preferred_facility_id="pref")
    assert r.strategy == ic.STRATEGY_PREFERRED
    assert [(a.facility_id, a.quantity) for a in r.allocations] == [("pref", 70), ("near", 30)]


def test_preferred_supplier_must_be_eligible():
    with pytest.raises(ValueError):
        allocate(100, [c("a", 5, 60)], "units", preferred_facility_id="missing")
