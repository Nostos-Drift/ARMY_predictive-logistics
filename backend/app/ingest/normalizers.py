import hashlib
from typing import Dict, Any, Optional
from datetime import datetime, timezone

# In-memory deduplication cache: retains recent signature hashes
_seen_signatures = set()
_MAX_SIGNATURES = 5000

def normalize_telemetry_reading(topic: str, raw_data: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    """
    Normalizes sensor readings from various formats into a standard structure.
    Tolerates duplicates, late, and out-of-order readings.
    """
    # 1. Deduplication check
    sig = hashlib.sha256(f"{topic}_{raw_data.get('timestamp')}_{raw_data.get('quantity')}_{raw_data.get('lat')}".encode()).hexdigest()
    if sig in _seen_signatures:
        return None  # duplicate ignored
    if len(_seen_signatures) >= _MAX_SIGNATURES:
        _seen_signatures.clear()
    _seen_signatures.add(sig)

    # 2. Parse timestamp
    ts_raw = raw_data.get("timestamp")
    if ts_raw:
        try:
            ts = datetime.fromisoformat(ts_raw.replace("Z", "+00:00"))
        except Exception:
            ts = datetime.now(timezone.utc)
    else:
        ts = datetime.now(timezone.utc)

    # 3. Topic parsing
    parts = topic.strip("/").split("/")

    # Vehicle GPS
    if "vehicle" in topic or "gps" in topic:
        vehicle_id = raw_data.get("vehicle_id")
        if not vehicle_id and len(parts) >= 2:
            vehicle_id = parts[1]
        return {
            "type": "vehicle_position",
            "vehicle_id": vehicle_id,
            "lat": float(raw_data.get("lat", raw_data.get("latitude", 0.0))),
            "lng": float(raw_data.get("lng", raw_data.get("longitude", 0.0))),
            "timestamp": ts,
            "raw": raw_data
        }

    # Stock / Tank telemetry
    location_id = raw_data.get("location_id")
    class_id = raw_data.get("class_id", "fuel_pol")

    # If topic is sensors/{location_id}/stock or sensors/{location_id}/tank
    if len(parts) >= 3 and parts[0] == "sensors":
        location_id = parts[1]
        if parts[2] == "tank":
            class_id = raw_data.get("class_id", "fuel_pol")
        elif parts[2] == "stock":
            class_id = raw_data.get("class_id", "fuel_pol")
    elif len(parts) >= 4 and parts[0] == "logistics":
        location_id = parts[2]
        class_id = parts[3]

    qty = float(raw_data.get("quantity", raw_data.get("level", 0.0)))

    return {
        "type": "stock_reading",
        "location_id": location_id,
        "class_id": class_id,
        "quantity": qty,
        "timestamp": ts,
        "source": "iot_sensor",
        "raw": raw_data
    }
