from typing import Optional, List, Dict, Any
from pydantic import BaseModel
from app.schemas.common import BaseSchema

class RoadEdgeOut(BaseSchema):
    id: str
    name: str
    from_node: str
    to_node: str
    length_km: float
    base_speed_kph: float
    max_vehicle_load: float
    status: str
    risk_score: float
    geom_geojson: Optional[str] = None

class RoadStatusUpdate(BaseModel):
    status: str
    risk_score: Optional[float] = None

class RouteRiskOut(BaseModel):
    edge_id: str
    edge_name: str
    id: Optional[str] = None
    name: Optional[str] = None
    status: str
    risk_score: float
    from_node: str
    to_node: str
    risk_level: str  # "LOW", "MEDIUM", "HIGH", "SEVERE"
    length_km: Optional[float] = None
