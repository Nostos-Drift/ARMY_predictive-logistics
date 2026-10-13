import logging
from typing import Dict, Any, Optional

logger = logging.getLogger("predictive_logistics.ingest.validators")

def validate_telemetry_payload(topic: str, payload: Dict[str, Any]) -> bool:
    """
    Validates required fields and numerical ranges on incoming telemetry payloads.
    """
    try:
        if "gps" in topic or "vehicle" in topic:
            if "vehicle_id" not in payload and "id" not in payload:
                return False
            lat = payload.get("lat") or payload.get("latitude")
            lng = payload.get("lng") or payload.get("longitude")
            if lat is None or lng is None:
                return False
            if not (-90.0 <= float(lat) <= 90.0 and -180.0 <= float(lng) <= 180.0):
                return False
            return True

        # Stock / Tank telemetry
        if "quantity" not in payload and "level" not in payload:
            return False
        qty = float(payload.get("quantity", payload.get("level", 0.0)))
        if qty < 0.0 or qty > 5000000.0:  # Sensible upper bound for tank capacity
            return False

        return True
    except (ValueError, TypeError) as e:
        logger.warning(f"Payload validation failed for topic {topic}: {e}")
        return False
