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
