"""
API and workflow tests for the connected inventory network.

Runs against an isolated temporary SQLite database (never the shipped
logistics.db). Base targets come from a controlled stand-in for the DoS engine,
so every expected quantity below is exact.
"""
import threading
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.errors import AppError
from app.core.security import get_password_hash
from app.db.base import Base
from app.db.seed_supply import destination_point
from app.db.session import get_db
from app.main import app
from app.models.models import (
    Alert, FacilityInventory, Location, StockLevel, SupplyClass, SupplyFacility, SupplyProposal, SystemConfig, User,
)
from app.services import supply_proposals
from app.services.dos_engine import dos_engine
from app.services.supply_network import now_utc

BASE = ("base_test", 30.0, 78.0)
OTHER = ("base_other", 30.05, 78.05)
TARGETS = {}  # (location_id, class_id) -> target quantity used by the stand-in DoS engine
SEVERITY = {}  # (location_id, class_id) -> DoS severity override (default WARNING)


def _fake_dos(db, simulated_closures=None, simulated_edge_risks=None, location_ids=None):
    rows = []
    q = db.query(Location)
    if location_ids is not None:
        q = q.filter(Location.id.in_(location_ids))
    for loc in q.all():
        for sc in db.query(SupplyClass).all():
            reading = (
                db.query(StockLevel)
                .filter(StockLevel.location_id == loc.id, StockLevel.class_id == sc.id)
                .order_by(StockLevel.timestamp.desc())
                .first()
            )
            stock = reading.quantity if reading else 0.0
            rows.append({
                "location_id": loc.id, "location_name": loc.name, "class_id": sc.id, "class_name": sc.name,
                "unit": sc.unit, "current_stock": stock, "has_stock_reading": reading is not None,
                "stock_reading_id": reading.id if reading else None,
                "stock_timestamp": reading.timestamp.isoformat() if reading else None,
                "stock_source": reading.source if reading else None,
                "target_stock": TARGETS.get((loc.id, sc.id), 0.0), "target_days": 10.0,
                "severity": SEVERITY.get((loc.id, sc.id), "WARNING"), "dos_p50": 5.0, "required_reserve_days": 3.0, "lead_time_days": 3.0,
                "expected_closure_days": 0.0, "daily_demand_p50": 10.0, "daily_demand_p90": 12.0,
                "forecast_method": "test stand-in", "forecast_horizon_days": 7, "explanation": "test",
            })
    return rows


def _facility(db, fid, km, bearing, items, status="active"):
    lat, lon = destination_point(BASE[1], BASE[2], bearing, km)
    db.add(SupplyFacility(id=fid, code=fid.upper(), name=f"Facility {fid}", latitude=lat, longitude=lon, status=status))
    for class_id, on_hand, reserved, protected, extra in items:
        db.add(FacilityInventory(
            facility_id=fid, class_id=class_id, on_hand=on_hand, reserved=reserved, protected_minimum=protected,
            unit=extra.get("unit", {"fuel_pol": "litres", "medical": "kits", "water": "litres"}[class_id]),
            updated_at=now_utc() - timedelta(days=extra.get("age_days", 0.1)),
        ))


def seed(db):
    db.add_all([
        SupplyClass(id="fuel_pol", name="Fuel", unit="litres"),
        SupplyClass(id="medical", name="Medical", unit="kits"),
        SupplyClass(id="water", name="Water", unit="litres"),
    ])
    for lid, lat, lon in (BASE, OTHER):
        db.add(Location(id=lid, name=lid.replace("_", " ").title(), type="forward_post", latitude=lat, longitude=lon, altitude_m=1000, strength=100))
    db.add(SystemConfig(key="supply_search_radius_km", value="150"))
    db.add(SystemConfig(key="inventory_stale_after_hours", value="168"))
    db.add_all([
        User(name="Planner", username="planner", password_hash=get_password_hash("p"), role="planner"),
        User(name="Commander", username="cmdr", password_hash=get_password_hash("c"), role="field_commander", location_id=BASE[0]),
    ])
    now = now_utc()
    for lid in (BASE[0], OTHER[0]):
        db.add(StockLevel(location_id=lid, class_id="fuel_pol", quantity=400.0, timestamp=now, source="manual"))
        db.add(StockLevel(location_id=lid, class_id="medical", quantity=10.0, timestamp=now, source="manual"))
        db.add(StockLevel(location_id=lid, class_id="water", quantity=5000.0, timestamp=now, source="manual"))
    # fuel: target 1000 -> shortage 600.
    _facility(db, "f_near", 5, 0, [("fuel_pol", 500, 100, 100, {}), ("medical", 30, 0, 0, {}), ("water", 2.0, 0, 0.5, {"unit": "kilolitres"})])  # 300 L
    _facility(db, "f_prot", 8, 90, [("fuel_pol", 900, 0, 900, {})])                                   # all protected
    _facility(db, "f_mid", 12, 180, [("fuel_pol", 2000, 0, 500, {}), ("medical", 40, 0, 10, {})])     # 1500 L, 30 kits
    _facility(db, "f_stale", 3, 270, [("fuel_pol", 9000, 0, 0, {"age_days": 30})])                    # stale
    _facility(db, "f_inactive", 4, 45, [("fuel_pol", 9000, 0, 0, {})], status="inactive")
    _facility(db, "f_far", 400, 10, [("fuel_pol", 9000, 0, 0, {})])                                   # outside radius
    _facility(db, "f_packs", 6, 300, [("medical", 50, 0, 0, {"unit": "packs"})])                      # unknown unit
    db.commit()


@pytest.fixture()
def env(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'supply.db'}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    Session = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    db = Session()
    seed(db)
    db.close()
    SEVERITY.clear()
    TARGETS.clear()
    TARGETS.update({
        (BASE[0], "fuel_pol"): 1000.0, (BASE[0], "medical"): 110.0, (BASE[0], "water"): 4000.0,
        (OTHER[0], "fuel_pol"): 1700.0, (OTHER[0], "medical"): 10.0, (OTHER[0], "water"): 1000.0,
    })
    monkeypatch.setattr(dos_engine, "calculate_dos_for_all", _fake_dos)

    def _get_db():
        s = Session()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = _get_db
    client = TestClient(app)
    try:
        yield client, Session
    finally:
        app.dependency_overrides.pop(get_db, None)
        engine.dispose()


def login(client, user="planner", pw="p"):
    r = client.post("/api/v1/auth/login", json={"username": user, "password": pw})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def recommend(client, h, base=BASE[0], cls="fuel_pol", preferred=None):
    body = {"base_location_id": base, "class_id": cls}
    if preferred:
        body["preferred_facility_id"] = preferred
    return client.post("/api/v1/supply/recommendations", json=body, headers=h)


def propose(client, h, rec, **extra):
    body = {
        "base_location_id": rec["base"]["id"], "class_id": rec["item"]["class_id"],
        "inventory_fingerprint": rec["inventory_fingerprint"], "fingerprint_components": rec["fingerprint_components"],
        **extra,
    }
    return client.post("/api/v1/supply/proposals", json=body, headers=h)


def inventory_snapshot(Session):
    s = Session()
    try:
        return sorted((i.facility_id, i.class_id, i.on_hand, i.reserved, i.protected_minimum, i.version) for i in s.query(FacilityInventory).all())
    finally:
        s.close()


# ---------------------------------------------------------------- base inventory

def test_base_inventory_contract(env):
    client, _ = env
    h = login(client)
    r = client.get(f"/api/v1/supply/bases/{BASE[0]}/inventory", headers=h)
    assert r.status_code == 200
    items = {i["class_id"]: i for i in r.json()["items"]}
    fuel = items["fuel_pol"]
    assert fuel["on_hand"] == 400 and fuel["usable"] == 400 and fuel["target"] == 1000 and fuel["shortage"] == 600
    assert fuel["reserved"] is None and fuel["reserved_tracked"] is False
    assert fuel["status"] == "low" and fuel["freshness"] == "fresh"
    assert items["water"]["status"] == "sufficient" and items["water"]["shortage"] == 0
    assert r.json()["data_label"].startswith("Synthetic")


def test_missing_base_and_class_return_404(env):
    client, _ = env
    h = login(client)
    assert client.get("/api/v1/supply/bases/nope/inventory", headers=h).status_code == 404
    assert recommend(client, h, base="nope").status_code == 404
    assert recommend(client, h, cls="nope").status_code == 404
    assert client.post("/api/v1/supply/recommendations", json={"class_id": "fuel_pol"}, headers=h).status_code == 422


# ---------------------------------------------------------------- recommendations

def test_nearest_insufficient_supplier_is_not_presented_as_full(env):
    client, Session = env
    h = login(client)
    before = inventory_snapshot(Session)
    r = recommend(client, h)
    assert r.status_code == 200
    d = r.json()
    assert d["strategy"] == "nearest_full_single_supplier" and d["outcome"] == "full"
    assert d["calculation"]["shortage"] == 600
    assert [(l["facility_id"], l["quantity"]) for l in d["recommended"]] == [("f_mid", 600)]
    roles = {c["facility_id"]: c for c in d["candidates"]}
    assert roles["f_near"]["role"] == "alternative" and roles["f_near"]["can_cover_full_shortage"] is False
    assert roles["f_near"]["transferable"] == 300  # 500 - 100 reserved - 100 protected
    assert roles["f_prot"]["eligible"] is False and "No transferable stock" in roles["f_prot"]["reasons"][0]
    assert roles["f_stale"]["eligible"] is False and "stale" in roles["f_stale"]["reasons"][0]
    assert roles["f_inactive"]["eligible"] is False and "inactive" in roles["f_inactive"]["reasons"][0]
    assert roles["f_far"]["eligible"] is False and "search radius" in roles["f_far"]["reasons"][0]
    assert d["distance_type"] == "straight_line" and all(l["distance_type"] == "straight_line" for l in d["recommended"])
    # generating a recommendation never mutates stock or creates proposals
    assert inventory_snapshot(Session) == before
    s = Session()
    assert s.query(SupplyProposal).count() == 0
    s.close()


def test_multi_supplier_partial_with_indivisible_units_and_unit_rejection(env):
    client, _ = env
    h = login(client)
    d = recommend(client, h, cls="medical").json()
    # shortage 100 kits; near 30, mid 30 (40 - 10 protected); packs facility rejected
    assert d["calculation"]["shortage"] == 100
    assert d["strategy"] == "nearest_first_multi_supplier" and d["outcome"] == "partial"
    assert [(l["facility_id"], l["quantity"]) for l in d["recommended"]] == [("f_near", 30), ("f_mid", 30)]
    assert d["total_proposed"] == 60 and d["remaining_shortage"] == 40
    packs = next(c for c in d["candidates"] if c["facility_id"] == "f_packs")
    assert packs["eligible"] is False and "no defined conversion" in packs["reasons"][0]


def test_known_unit_conversion_and_no_shortage(env):
    client, _ = env
    h = login(client)
    TARGETS[(BASE[0], "water")] = 6000.0  # shortage 1000 L
    d = recommend(client, h, cls="water").json()
    near = next(c for c in d["candidates"] if c["facility_id"] == "f_near")
    assert near["recorded_unit"] == "kilolitres" and near["transferable"] == 1500  # (2.0 - 0.5) kL
    assert d["recommended"][0]["quantity"] == 1000 and d["recommended"][0]["facility_quantity"] == pytest.approx(1.0)
    TARGETS[(BASE[0], "water")] = 4000.0
    d = recommend(client, h, cls="water").json()
    assert d["outcome"] == "no_shortage" and d["recommended"] == []


def test_alternative_supplier_recomputes_allocation(env):
    client, _ = env
    h = login(client)
    d = recommend(client, h, preferred="f_near").json()
    assert d["strategy"] == "preferred_supplier_first"
    assert [(l["facility_id"], l["quantity"]) for l in d["recommended"]] == [("f_near", 300), ("f_mid", 300)]
    bad = recommend(client, h, preferred="f_prot")
    assert bad.status_code == 422 and bad.json()["code"] == "INELIGIBLE_SUPPLIER"


def test_verify_detects_inventory_change(env):
    client, _ = env
    h = login(client)
    d = recommend(client, h).json()
    body = {"base_location_id": BASE[0], "class_id": "fuel_pol", "inventory_fingerprint": d["inventory_fingerprint"],
            "fingerprint_components": d["fingerprint_components"]}
    assert client.post("/api/v1/supply/recommendations/verify", json=body, headers=h).json()["is_current"] is True
    r = client.patch("/api/v1/supply/facilities/f_mid/inventory/fuel_pol", json={"reserved": 200}, headers=h)
    assert r.status_code == 200
    v = client.post("/api/v1/supply/recommendations/verify", json=body, headers=h).json()
    assert v["is_current"] is False and any("Facility f_mid" in reason for reason in v["reasons"])
    # base stock change through the existing manual stock endpoint is detected as well
    d2 = recommend(client, h).json()
    body2 = {**body, "inventory_fingerprint": d2["inventory_fingerprint"], "fingerprint_components": d2["fingerprint_components"]}
    client.post("/api/v1/stock/manual", json={"location_id": BASE[0], "class_id": "fuel_pol", "quantity": 450}, headers=h)
    v2 = client.post("/api/v1/supply/recommendations/verify", json=body2, headers=h).json()
    assert v2["is_current"] is False and "stock reading changed" in " ".join(v2["reasons"])


# ---------------------------------------------------------------- proposals

def test_proposal_lifecycle_reservation_incoming_and_receipt(env):
    client, Session = env
    h = login(client)
    rec = recommend(client, h).json()
    before = inventory_snapshot(Session)
    r = propose(client, h, rec, idempotency_key="k-1")
    assert r.status_code == 201
    p = r.json()
    assert p["status"] == "pending_approval" and p["total_quantity"] == 600
    assert inventory_snapshot(Session) == before  # proposal creation never changes stock
    # idempotent retry returns the same proposal; a second distinct submission is refused
    assert propose(client, h, rec, idempotency_key="k-1").json()["id"] == p["id"]
    dup = propose(client, h, rec)
    assert dup.status_code == 409 and dup.json()["code"] == "PROPOSAL_ALREADY_PENDING"

    s = Session()
    pending_alerts = s.query(Alert).filter(Alert.type == "SUPPLY_PROPOSAL").all()
    assert len(pending_alerts) == 1 and not pending_alerts[0].is_acknowledged
    s.close()

    ok = client.post(f"/api/v1/supply/proposals/{p['id']}/approve", headers=h)
    assert ok.status_code == 200 and ok.json()["status"] == "approved"
    again = client.post(f"/api/v1/supply/proposals/{p['id']}/approve", headers=h)
    assert again.status_code == 409 and again.json()["code"] == "INVALID_TRANSITION"

    s = Session()
    mid = s.query(FacilityInventory).filter_by(facility_id="f_mid", class_id="fuel_pol").one()
    assert mid.reserved == 600 and mid.on_hand == 2000  # reserved, not deducted
    assert s.query(Alert).filter(Alert.type == "SUPPLY_PROPOSAL").one().acknowledged_by == "system"
    s.close()

    # approved supply counts as confirmed incoming, so the shortage disappears
    item = next(i for i in client.get(f"/api/v1/supply/bases/{BASE[0]}/inventory", headers=h).json()["items"] if i["class_id"] == "fuel_pol")
    assert item["confirmed_incoming"] == 600 and item["shortage"] == 0 and item["status"] == "sufficient"

    rcv = client.post(f"/api/v1/supply/proposals/{p['id']}/receive", headers=h)
    assert rcv.status_code == 200 and rcv.json()["status"] == "received"
    s = Session()
    mid = s.query(FacilityInventory).filter_by(facility_id="f_mid", class_id="fuel_pol").one()
    assert mid.reserved == 0 and mid.on_hand == 1400
    s.close()
    item = next(i for i in client.get(f"/api/v1/supply/bases/{BASE[0]}/inventory", headers=h).json()["items"] if i["class_id"] == "fuel_pol")
    assert item["on_hand"] == 1000 and item["confirmed_incoming"] == 0 and item["shortage"] == 0


def test_stale_recommendation_and_stale_proposal(env):
    client, Session = env
    h = login(client)
    rec = recommend(client, h).json()
    p = propose(client, h, rec).json()
    client.patch("/api/v1/supply/facilities/f_near/inventory/fuel_pol", json={"on_hand": 450}, headers=h)
    # creating from the old recommendation is refused
    stale_create = propose(client, h, rec)
    assert stale_create.status_code == 409 and stale_create.json()["code"] == "STALE_RECOMMENDATION"
    assert stale_create.json()["reasons"]
    # the pending proposal shows a live stale check and cannot be approved
    live = client.get(f"/api/v1/supply/proposals/{p['id']}", headers=h).json()["live_check"]
    assert live["is_current"] is False
    r = client.post(f"/api/v1/supply/proposals/{p['id']}/approve", headers=h)
    assert r.status_code == 409 and r.json()["code"] == "STALE_PROPOSAL"
    s = Session()
    assert s.get(SupplyProposal, p["id"]).status == "stale"
    assert s.query(FacilityInventory).filter_by(facility_id="f_mid", class_id="fuel_pol").one().reserved == 0
    assert s.query(Alert).filter(Alert.type == "SUPPLY_STALE").count() == 1
    s.close()


def test_two_proposals_cannot_reserve_the_same_stock(env):
    client, Session = env
    h = login(client)
    # both bases need fuel; f_mid is nearest full-capable for both
    a = propose(client, h, recommend(client, h, base=BASE[0]).json()).json()
    b = propose(client, h, recommend(client, h, base=OTHER[0]).json()).json()
    assert client.post(f"/api/v1/supply/proposals/{a['id']}/approve", headers=h).status_code == 200
    second = client.post(f"/api/v1/supply/proposals/{b['id']}/approve", headers=h)
    assert second.status_code == 409 and second.json()["code"] == "STALE_PROPOSAL"
    s = Session()
    mid = s.query(FacilityInventory).filter_by(facility_id="f_mid", class_id="fuel_pol").one()
    assert mid.reserved == 600  # only the first reservation
    assert mid.on_hand - mid.reserved - mid.protected_minimum >= 0
    s.close()


def test_concurrent_approval_of_same_proposal_succeeds_once(env):
    client, Session = env
    h = login(client)
    p = propose(client, h, recommend(client, h).json()).json()
    results = []
    barrier = threading.Barrier(2)

    def worker():
        s = Session()
        try:
            user = s.query(User).filter_by(username="planner").one()
            barrier.wait()
            supply_proposals.approve(s, user, p["id"])
            results.append("ok")
        except AppError as exc:
            results.append(exc.code)
        finally:
            s.close()

    threads = [threading.Thread(target=worker) for _ in range(2)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert results.count("ok") == 1 and len(results) == 2
    assert set(results) - {"ok"} <= {"CONFLICT", "INVALID_TRANSITION"}
    s = Session()
    assert s.query(FacilityInventory).filter_by(facility_id="f_mid", class_id="fuel_pol").one().reserved == 600
    assert s.get(SupplyProposal, p["id"]).status == "approved"
    assert s.query(Alert).filter(Alert.type == "SUPPLY_STALE").count() == 0  # the loser must not raise a false alert
    s.close()


def test_cancel_approved_releases_reservation_and_reject(env):
    client, Session = env
    h = login(client)
    p = propose(client, h, recommend(client, h).json()).json()
    client.post(f"/api/v1/supply/proposals/{p['id']}/approve", headers=h)
    r = client.post(f"/api/v1/supply/proposals/{p['id']}/cancel", headers=h)
    assert r.status_code == 200 and r.json()["status"] == "cancelled"
    s = Session()
    assert s.query(FacilityInventory).filter_by(facility_id="f_mid", class_id="fuel_pol").one().reserved == 0
    s.close()
    p2 = propose(client, h, recommend(client, h).json()).json()
    rej = client.post(f"/api/v1/supply/proposals/{p2['id']}/reject", json={"note": "not needed"}, headers=h)
    assert rej.status_code == 200 and rej.json()["status"] == "rejected"


def test_nothing_to_propose_when_no_shortage(env):
    client, _ = env
    h = login(client)
    rec = recommend(client, h, cls="water").json()
    assert rec["outcome"] == "no_shortage"
    r = propose(client, h, rec)
    assert r.status_code == 422 and r.json()["code"] == "NOTHING_TO_PROPOSE"


def test_role_and_location_boundaries(env):
    client, _ = env
    planner = login(client)
    cmdr = login(client, "cmdr", "c")
    assert recommend(client, cmdr, base=OTHER[0]).status_code == 403
    assert client.get(f"/api/v1/supply/bases/{OTHER[0]}/inventory", headers=cmdr).status_code == 403
    rec = recommend(client, cmdr).json()
    p = propose(client, cmdr, rec).json()  # a commander may request supply for their own post
    assert client.post(f"/api/v1/supply/proposals/{p['id']}/approve", headers=cmdr).status_code == 403
    assert client.post(f"/api/v1/supply/proposals/{p['id']}/approve", headers=planner).status_code == 200
    assert client.patch("/api/v1/supply/facilities/f_mid/inventory/fuel_pol", json={"on_hand": 1}, headers=cmdr).status_code == 403
    assert [s["location_id"] for s in client.get("/api/v1/supply/bases/status", headers=cmdr).json()] == [BASE[0]]


def test_facility_inventory_validation(env):
    client, _ = env
    h = login(client)
    assert client.patch("/api/v1/supply/facilities/f_mid/inventory/fuel_pol", json={"on_hand": -5}, headers=h).status_code == 422
    assert client.patch("/api/v1/supply/facilities/f_mid/inventory/fuel_pol", json={"reserved": 5000}, headers=h).status_code == 422
    assert client.patch("/api/v1/supply/facilities/f_mid/inventory/rations", json={"on_hand": 5}, headers=h).status_code == 404
    facs = client.get("/api/v1/supply/facilities", headers=h).json()
    assert len(facs) == 7 and all(f["is_synthetic"] for f in facs)


def test_recalculated_proposal_supersedes_stale_pending_one(env):
    client, Session = env
    h = login(client)
    old = propose(client, h, recommend(client, h).json()).json()
    client.patch("/api/v1/supply/facilities/f_mid/inventory/fuel_pol", json={"reserved": 100}, headers=h)
    new = propose(client, h, recommend(client, h).json())
    assert new.status_code == 201 and new.json()["id"] != old["id"]
    s = Session()
    stale = s.get(SupplyProposal, old["id"])
    assert stale.status == "stale" and stale.status_reason.startswith("Superseded")
    assert s.query(SupplyProposal).filter_by(status="pending_approval").count() == 1
    s.close()


def test_inventory_alerts_deduplicate_and_close_when_resolved(env):
    from app.services import inventory_alerts
    _, Session = env
    s = Session()
    try:
        SEVERITY[(BASE[0], "medical")] = "CRITICAL"
        first = inventory_alerts.scan(s)
        assert first["created"] == 1
        assert inventory_alerts.scan(s)["created"] == 0  # same condition: no duplicate
        open_crit = s.query(Alert).filter_by(type="INVENTORY_CRITICAL", is_acknowledged=False).all()
        assert len(open_crit) == 1 and open_crit[0].location_id == BASE[0]

        SEVERITY.clear()  # condition resolved
        assert inventory_alerts.scan(s)["closed"] == 1
        closed = s.query(Alert).filter_by(type="INVENTORY_CRITICAL").one()
        assert closed.is_acknowledged and closed.acknowledged_by == "system"

        # a reading older than the freshness limit raises one stale notice for that base
        old = s.query(StockLevel).filter_by(location_id=OTHER[0], class_id="water").one()
        old.timestamp = now_utc() - timedelta(days=30)
        s.commit()
        inventory_alerts.scan(s)
        stale = s.query(Alert).filter_by(type="INVENTORY_STALE", is_acknowledged=False).all()
        assert [a.location_id for a in stale] == [OTHER[0]]
    finally:
        s.close()
