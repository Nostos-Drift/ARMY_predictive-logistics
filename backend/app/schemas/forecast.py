from typing import List, Optional, Dict, Any, Union
from pydantic import BaseModel
from app.schemas.common import BaseSchema

class ForecastFactor(BaseModel):
    feature: str
    impact: str  # "increases_demand", "decreases_demand"
    weight: float

class ForecastExplanation(BaseModel):
    summary: str
    factors: List[Union[ForecastFactor, str, Dict[str, Any]]] = []
    top_3_drivers: Optional[List[str]] = None

class ForecastPoint(BaseModel):
    date: str
    p10: float
    p50: float
    p90: float
    explanation: ForecastExplanation

class ForecastOut(BaseModel):
    location_id: str
    class_id: str
    horizon_days: int
    confidence: str = "high"
    forecast_points: List[ForecastPoint]
