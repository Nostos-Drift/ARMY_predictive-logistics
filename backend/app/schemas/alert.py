from typing import Optional, List, Dict
from datetime import datetime
from pydantic import BaseModel
from app.schemas.common import BaseSchema

class AlertOut(BaseSchema):
    id: str
    severity: str
    type: str
    location_id: Optional[str] = None
    message: str
    reason: Optional[str] = None
    recommended_action: Optional[str] = None
    created_at: datetime
    acknowledged_by: Optional[str] = None
    is_acknowledged: bool

class AlertAckRequest(BaseModel):
    acknowledged: bool = True

class AlertSummaryOut(BaseModel):
    total_active: int
    critical: int
    warning: int
    watch: int
    unacknowledged: int
    recent_alerts: List[AlertOut]
