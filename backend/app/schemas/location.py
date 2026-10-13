from typing import List, Optional, Any, Dict
from pydantic import BaseModel
from app.schemas.common import BaseSchema

class LocationOut(BaseSchema):
    id: str
    name: str
    type: str
    latitude: float
    longitude: float
    altitude_m: float
    strength: int
    storage_capacity: float
    geom_geojson: Optional[str] = None

class LocationStatusOut(BaseModel):
    location: LocationOut
    worst_severity: str
    dos_summary: List[Dict[str, Any]]
    alerts: List[Dict[str, Any]]
