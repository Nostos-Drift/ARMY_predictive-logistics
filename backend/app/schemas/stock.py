from typing import Optional
from datetime import datetime
from pydantic import BaseModel
from app.schemas.common import BaseSchema

class SupplyClassOut(BaseSchema):
    id: str
    name: str
    unit: str
    shelf_life_days: int
    cold_chain_required: bool
    default_scale_per_person_day: float

class StockLevelOut(BaseSchema):
    id: str
    location_id: str
    class_id: str
    quantity: float
    timestamp: datetime
    source: str

class StockManualCreate(BaseModel):
    location_id: str
    class_id: str
    quantity: float
    source: Optional[str] = "manual"

class StockHistoryOut(BaseSchema):
    id: str
    location_id: str
    class_id: str
    date: datetime
    quantity: float
    avg_temp_c: float
    strength: int
    tempo_index: float
    notes: Optional[str] = None
