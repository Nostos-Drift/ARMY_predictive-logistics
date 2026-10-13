from typing import Optional, Dict, Any
from datetime import datetime
from pydantic import BaseModel
from app.schemas.common import BaseSchema

class SystemConfigOut(BaseSchema):
    key: str
    value: str
    description: Optional[str] = None

class SystemConfigUpdate(BaseModel):
    value: str
    description: Optional[str] = None

class AuditLogOut(BaseSchema):
    id: str
    user: str
    action: str
    timestamp: datetime
    details_json: Optional[Dict[str, Any]] = None
