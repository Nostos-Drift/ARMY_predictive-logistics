import pytest
import asyncio
from datetime import datetime, timezone, timedelta
from app.ingest.validators import validate_telemetry_payload
from app.ingest.normalizers import normalize_telemetry_reading, _seen_signatures
from app.realtime.event_bus import EventBus

def test_telemetry_payload_validation():
    # 1. Valid GPS
    assert validate_telemetry_payload("vehicles/convoy_01/gps", {
        "vehicle_id": "convoy_01",
        "lat": 34.52,
        "lng": 76.12
    }) is True

    # 2. Invalid GPS out of bounds
    assert validate_telemetry_payload("vehicles/convoy_01/gps", {
        "vehicle_id": "convoy_01",
        "lat": 95.0,  # Invalid latitude > 90
        "lng": 76.12
    }) is False

    # 3. Missing coordinates
    assert validate_telemetry_payload("vehicles/convoy_01/gps", {
        "vehicle_id": "convoy_01"
    }) is False

    # 4. Valid stock / tank reading
    assert validate_telemetry_payload("sensors/post_alpha/tank", {
        "location_id": "post_alpha",
        "quantity": 1850.0
    }) is True

    # 5. Invalid negative stock
    assert validate_telemetry_payload("sensors/post_alpha/tank", {
        "location_id": "post_alpha",
        "quantity": -50.0
    }) is False

def test_telemetry_normalization_and_deduplication():
    _seen_signatures.clear()
    now_iso = datetime.now(timezone.utc).isoformat()
    raw = {
        "timestamp": now_iso,
        "quantity": 3400.0,
        "class_id": "fuel_pol"
    }

    # First arrival normalizes correctly
    reading1 = normalize_telemetry_reading("sensors/post_bravo/tank", raw)
    assert reading1 is not None
    assert reading1["location_id"] == "post_bravo"
    assert reading1["quantity"] == 3400.0
    assert reading1["class_id"] == "fuel_pol"

    # Duplicate arrival (same timestamp, quantity, topic) is rejected/ignored
    reading_duplicate = normalize_telemetry_reading("sensors/post_bravo/tank", raw)
    assert reading_duplicate is None

    # Late / out-of-order arrival with older timestamp is tolerated and normalized
    older_ts = (datetime.now(timezone.utc) - timedelta(hours=3)).isoformat()
    raw_older = {
        "timestamp": older_ts,
        "quantity": 3550.0,
        "class_id": "fuel_pol"
    }
    reading_older = normalize_telemetry_reading("sensors/post_bravo/tank", raw_older)
    assert reading_older is not None
    assert reading_older["quantity"] == 3550.0

@pytest.mark.asyncio
async def test_event_bus_pub_sub():
    bus = EventBus()
    received_events = []

    async def sample_handler(data):
        received_events.append(data)

    bus.subscribe("stock_update", sample_handler)

    test_payload = {"location_id": "post_alpha", "class_id": "fuel_pol", "new_dos": 21.4}
    await bus.publish("stock_update", test_payload)

    # Allow asyncio loop task to execute
    await asyncio.sleep(0.05)

    assert len(received_events) == 1
    assert received_events[0]["location_id"] == "post_alpha"
    assert received_events[0]["new_dos"] == 21.4
