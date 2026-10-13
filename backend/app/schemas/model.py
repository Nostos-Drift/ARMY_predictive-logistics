from typing import Optional, Dict, Any
from datetime import datetime
from pydantic import BaseModel
from app.schemas.common import BaseSchema

class ModelRegistryOut(BaseSchema):
    id: str
    model_name: str
    class_id: Optional[str] = None
    version: str
    metrics_json: Optional[Dict[str, Any]] = None
    training_date: datetime
    is_active: bool
    artifact_path: Optional[str] = None
    parameters_json: Optional[Dict[str, Any]] = None

class RetrainRequest(BaseModel):
    class_ids: Optional[list[str]] = None
    force: bool = False

class RollbackRequest(BaseModel):
    target_version: Optional[str] = None
