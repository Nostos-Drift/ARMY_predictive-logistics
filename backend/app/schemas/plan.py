from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel
from app.schemas.common import BaseSchema

class PlanLegOut(BaseSchema):
    id: str
    plan_id: str
    from_location_id: str
    to_location_id: str
    class_id: str
    quantity: float
    mode: str
    vehicle_id: Optional[str] = None
    depart_time: datetime
    eta: datetime
    risk_score: float

class MovementPlanOut(BaseSchema):
    id: str
    status: str
    created_by: str
    created_at: datetime
    approved_by: Optional[str] = None
    approved_at: Optional[datetime] = None
    total_risk_score: float
    total_cost: float
    notes: Optional[str] = None
    legs: List[PlanLegOut]

class PlanGenerateRequest(BaseModel):
    target_locations: Optional[List[str]] = None
    urgency_filter: Optional[str] = "critical"  # "all", "critical", "warning"
    max_solve_time_seconds: Optional[float] = 5.0

class PlanUpdatePatch(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None
