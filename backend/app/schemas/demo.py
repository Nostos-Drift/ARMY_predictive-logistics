from typing import Optional, Dict, Any
from pydantic import BaseModel

class DemoInjectRequest(BaseModel):
    event_type: str  # "road_closure", "cold_snap", "fuel_leak", "strength_surge", "iot_outage"
    target_location_id: Optional[str] = "post_alpha"
    target_edge_id: Optional[str] = "edge_kestrel_pass"
    severity_multiplier: Optional[float] = 1.0

class DemoStatusResponse(BaseModel):
    demo_active: bool
    active_events: list[str]
    affected_locations: list[str]
    system_state: str  # "NORMAL", "CRITICAL_DRIFT", "DISRUPTED"

class DemoResetResponse(BaseModel):
    status: str
    message: str
    reset_duration_seconds: float
