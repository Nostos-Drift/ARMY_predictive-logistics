from typing import Optional, List, Dict, Any
from pydantic import BaseModel
from app.schemas.common import BaseSchema

class VehicleOut(BaseSchema):
    id: str
    name: str
    type: str
    capacity_kg: float
    location_id: Optional[str] = None
    status: str
    range_km: float
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None

class VehicleTrackOut(BaseModel):
    vehicle: VehicleOut
    trail: List[Dict[str, Any]]
