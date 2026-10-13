from typing import List, Optional, Dict, Any
from datetime import datetime
from pydantic import BaseModel
from app.schemas.common import BaseSchema

class ScenarioRunRequest(BaseModel):
    name: str
    closed_edge_ids: Optional[List[str]] = []
    temp_drop_c: Optional[float] = 0.0
    strength_multiplier_pct: Optional[float] = 0.0
    convoy_delay_days: Optional[float] = 0.0
    disabled_modes: Optional[List[str]] = []

class ScenarioOut(BaseSchema):
    id: str
    name: str
    params_json: Dict[str, Any]
    result_json: Dict[str, Any]
    created_at: datetime

class ScenarioCompareRequest(BaseModel):
    scenario_id_1: Optional[str] = None  # None indicates live baseline
    scenario_id_2: str

class ScenarioCompareOut(BaseModel):
    baseline_critical_count: int
    scenario_critical_count: int
    newly_critical_posts: List[str]
    delta_stock_burn_pct: float
    recommended_mode_shift: List[Dict[str, Any]]
