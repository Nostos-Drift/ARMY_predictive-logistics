from typing import List
from pydantic import BaseModel

class PrepositionItemOut(BaseModel):
    location_id: str
    location_name: str
    class_id: str
    class_name: str
    unit: str
    current_stock: float
    storage_capacity: float
    projected_demand_p90: float
    winter_buffer_qty: float
    recommended_preposition_qty: float
    space_available_ok: bool
    priority: str  # "HIGH", "MEDIUM", "LOW"

class PrepositioningResponse(BaseModel):
    horizon_weeks: int
    winter_cutoff_date: str
    total_cargo_weight_kg: float
    recommendations: List[PrepositionItemOut]
