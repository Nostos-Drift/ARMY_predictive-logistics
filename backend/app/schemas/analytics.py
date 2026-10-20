from typing import List, Optional, Dict, Any
from pydantic import BaseModel

class KPIsResponse(BaseModel):
    critical_count: int
    warning_count: int
    watch_count: int
    ok_count: int
    avg_dos: float
    pending_plans_count: int
    overall_forecast_accuracy_pct: float
    active_alerts_count: int

class ForecastAccuracyOut(BaseModel):
    class_id: str
    class_name: str
    mape: float
    mae: float
    accuracy_pct: float
    samples_evaluated: int

class AnomalyOut(BaseModel):
    id: str
    location_id: str
    location_name: str
    class_id: str
    class_name: str
    detected_at: str
    type: str  # "SUDDEN_DROP", "HISTORICAL_OUTLIER"
    z_score: float
    details: str

class InventoryCategoryStatus(BaseModel):
    name: str
    percentage: int
    greenPct: int
    orangePct: int
    redPct: int

class ConvoyStatusItem(BaseModel):
    id: str
    route: str
    eta: str
    status: str
    variant: str

class RiskPostItem(BaseModel):
    post: str
    locId: str
    risk: str
    variant: str

class DemandForecastPoint(BaseModel):
    date: str
    predicted: float
    rangeMin: float
    rangeMax: float
    currentStock: float

class DashboardSummaryOut(BaseModel):
    total_forward_posts: int
    active_convoys_count: int
    critical_shortages_count: int
    avg_delivery_time_days: Optional[float] = None
    current_weather_temp_c: Optional[float] = None
    weather_summary_note: str
    alerts: List[Dict[str, Any]]
    inventory_status: List[InventoryCategoryStatus]
    demand_forecast_14d: List[DemandForecastPoint]
    convoys_today: List[ConvoyStatusItem]
    top_risk_posts: List[RiskPostItem]
