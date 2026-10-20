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
    # Fields the DoS engine always computed but the schema used to drop; the Inventory
    # workspace charts read dos_p50, so they rendered empty without them.
    altitude_m: Optional[float] = None
    strength: Optional[int] = None
    daily_demand_p50: Optional[float] = None
    daily_demand_p90: Optional[float] = None
    dos_p50: Optional[float] = None
    dos_p90: Optional[float] = None
    target_days: Optional[float] = None
    target_stock: Optional[float] = None
    has_stock_reading: Optional[bool] = None
    forecast_method: Optional[str] = None

class DoSResponse(BaseModel):
    total_locations: int
    critical_count: int
    warning_count: int
    watch_count: int
    ok_count: int
    items: List[DoSItemOut]
