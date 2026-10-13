from typing import List, Optional
from pydantic import BaseModel

class DoSItemOut(BaseModel):
    location_id: str
    location_name: str
    location_type: str
    class_id: str
    class_name: str
    current_stock: float
    unit: str
    burn_rate_per_day: float
    current_dos: float
    lead_time_days: float
    closure_risk: float
    expected_closure_days: float
    required_reserve_days: float
    severity: str  # "OK", "WATCH", "WARNING", "CRITICAL"
    status_reason: str
    recommended_resupply_qty: float

class DoSResponse(BaseModel):
    total_locations: int
    critical_count: int
    warning_count: int
    watch_count: int
    ok_count: int
    items: List[DoSItemOut]
