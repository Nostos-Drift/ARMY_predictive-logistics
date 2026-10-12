from typing import List, Optional, Dict, Any
from datetime import datetime, date
from pydantic import BaseModel, Field

# Auth schemas
class LoginRequest(BaseModel):
    username: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    username: str
    name: str
    location_id: Optional[str] = None

class TokenData(BaseModel):
    username: Optional[str] = None
    role: Optional[str] = None
    location_id: Optional[str] = None

class UserOut(BaseModel):
    id: str
    name: str
    username: str
    role: str
    location_id: Optional[str] = None

    class Config:
        from_attributes = True

# Location schemas
class LocationOut(BaseModel):
    id: str
    name: str
    type: str
    latitude: float
    longitude: float
    altitude_m: float
    strength: int
    storage_capacity: float
    geom_geojson: Optional[str] = None

    class Config:
        from_attributes = True

# Supply Class schemas
class SupplyClassOut(BaseModel):
    id: str
    name: str
    unit: str
    shelf_life_days: int
    cold_chain_required: bool
    default_scale_per_person_day: float

    class Config:
        from_attributes = True

# Stock schemas
class StockLevelOut(BaseModel):
    id: str
    location_id: str
    class_id: str
    quantity: float
    timestamp: datetime
    source: str

    class Config:
        from_attributes = True

class StockManualCreate(BaseModel):
    location_id: str
    class_id: str
    quantity: float
    source: str = "manual"

# Forecast schemas
class ForecastPoint(BaseModel):
    date: date
    p10: float
    p50: float
    p90: float
    explanation: Optional[Dict[str, Any]] = None

class ForecastOut(BaseModel):
    location_id: str
    location_name: str
    class_id: str
    class_name: str
    unit: str
    forecast_points: List[ForecastPoint]
    model_version: str

# Days of Supply (DoS) schemas
class DoSItemOut(BaseModel):
    location_id: str
    location_name: str
    location_type: str
    altitude_m: float
    strength: int
    class_id: str
    class_name: str
    unit: str
    current_stock: float
    daily_demand_p50: float
    daily_demand_p90: float
    dos_p50: float
    dos_p90: float
    lead_time_days: float
    closure_risk: float
    expected_closure_days: float
    required_reserve_days: float
    severity: str  # "OK", "WATCH", "WARNING", "CRITICAL"
    recommended_resupply_qty: float
    explanation: str

class DoSResponse(BaseModel):
    total_locations: int
    critical_count: int
    warning_count: int
    watch_count: int
    ok_count: int
    items: List[DoSItemOut]

# Alert schemas
class AlertOut(BaseModel):
    id: str
    severity: str
    type: str
    location_id: Optional[str] = None
    location_name: Optional[str] = None
    message: str
    created_at: datetime
    acknowledged_by: Optional[str] = None
    is_acknowledged: bool

    class Config:
        from_attributes = True

class AlertAckRequest(BaseModel):
    acknowledged_by: Optional[str] = None

# Road & Route schemas
class RoadEdgeOut(BaseModel):
    id: str
    name: str
    from_node: str
    to_node: str
    length_km: float
    base_speed_kph: float
    max_vehicle_load: float
    status: str
    risk_score: float
    geom_geojson: Optional[str] = None

    class Config:
        from_attributes = True

class RoadStatusUpdate(BaseModel):
    status: str  # "open", "restricted", "closed"
    risk_score: Optional[float] = None

# Vehicle schemas
class VehicleOut(BaseModel):
    id: str
    name: str
    type: str
    capacity_kg: float
    location_id: Optional[str] = None
    status: str
    range_km: float
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None

    class Config:
        from_attributes = True

# Movement Plan schemas
class PlanLegOut(BaseModel):
    id: str
    plan_id: str
    from_location_id: str
    to_location_id: str
    from_name: Optional[str] = None
    to_name: Optional[str] = None
    class_id: str
    class_name: Optional[str] = None
    quantity: float
    unit: Optional[str] = None
    mode: str
    vehicle_id: Optional[str] = None
    depart_time: datetime
    eta: datetime
    risk_score: float

    class Config:
        from_attributes = True

class MovementPlanOut(BaseModel):
    id: str
    status: str
    created_by: str
    created_at: datetime
    approved_by: Optional[str] = None
    approved_at: Optional[datetime] = None
    total_risk_score: float
    total_cost: float
    notes: Optional[str] = None
    legs: List[PlanLegOut] = []

    class Config:
        from_attributes = True

class PlanGenerateRequest(BaseModel):
    target_locations: Optional[List[str]] = None
    urgency_filter: Optional[str] = "all"  # "all", "critical_only"

# Scenario schemas
class ScenarioRunRequest(BaseModel):
    name: str
    closed_edge_ids: List[str] = []
    strength_multiplier_pct: float = 0.0  # e.g., +20%
    convoy_delay_days: float = 0.0
    temp_drop_c: float = 0.0
    disabled_modes: List[str] = []  # e.g., ["truck"] or ["helicopter"]

class ScenarioOut(BaseModel):
    id: str
    name: str
    params: Dict[str, Any]
    results: Dict[str, Any]
    created_at: datetime

# Prepositioning schemas
class PrepositioningItem(BaseModel):
    depot_id: str
    depot_name: str
    class_id: str
    class_name: str
    current_depot_stock: float
    recommended_forward_stockpile: float
    net_transfer_required: float
    seasonal_risk_factor: float
    rational: str

class PrepositioningResponse(BaseModel):
    planning_horizon_weeks: int
    recommendations: List[PrepositioningItem]

# Analytics & Learning Loop schemas
class ForecastAccuracyOut(BaseModel):
    class_id: str
    class_name: str
    mape_pct: float
    rmse: float
    sample_count: int
    status: str

# Config schema
class SystemConfigOut(BaseModel):
    key: str
    value: str
    description: Optional[str] = None

    class Config:
        from_attributes = True
