from typing import Dict, List, Optional
from pydantic import BaseModel, Field


# ---------------------------------------------------------------- requests

class RecommendationRequest(BaseModel):
    base_location_id: str = Field(..., min_length=1, max_length=50)
    class_id: str = Field(..., min_length=1, max_length=50)
    preferred_facility_id: Optional[str] = Field(None, max_length=50)


class VerifyRequest(BaseModel):
    base_location_id: str = Field(..., min_length=1, max_length=50)
    class_id: str = Field(..., min_length=1, max_length=50)
    inventory_fingerprint: str = Field(..., min_length=1, max_length=64)
    fingerprint_components: Optional[Dict[str, str]] = None


class ProposalCreate(VerifyRequest):
    preferred_facility_id: Optional[str] = Field(None, max_length=50)
    idempotency_key: Optional[str] = Field(None, max_length=100)


class ProposalDecision(BaseModel):
    note: Optional[str] = Field(None, max_length=500)


class FacilityInventoryUpdate(BaseModel):
    on_hand: Optional[float] = None
    reserved: Optional[float] = None
    protected_minimum: Optional[float] = None
    mark_counted: bool = False


# ---------------------------------------------------------------- responses

class BaseInventoryItem(BaseModel):
    class_id: str
    class_name: str
    unit: str
    divisible: bool
    has_reading: bool
    data_problem: Optional[str] = None
    on_hand: Optional[float] = None
    reserved: Optional[float] = None
    reserved_tracked: bool
    usable: Optional[float] = None
    target: Optional[float] = None
    target_days: Optional[float] = None
    confirmed_incoming: float
    confirmed_incoming_proposal_ids: List[str]
    shortage: Optional[float] = None
    status: str
    dos_severity: Optional[str] = None
    dos_days: Optional[float] = None
    required_reserve_days: Optional[float] = None
    lead_time_days: Optional[float] = None
    expected_closure_days: Optional[float] = None
    daily_demand_p50: Optional[float] = None
    daily_demand_p90: Optional[float] = None
    forecast_method: Optional[str] = None
    forecast_horizon_days: Optional[int] = None
    dos_explanation: Optional[str] = None
    last_updated: Optional[str] = None
    age_hours: Optional[float] = None
    freshness: Optional[str] = None
    source: Optional[str] = None
    pending_proposal_id: Optional[str] = None


class BaseLocationInfo(BaseModel):
    id: str
    name: str
    type: str
    latitude: float
    longitude: float
    altitude_m: Optional[float] = None
    strength: Optional[int] = None
    storage_capacity: Optional[float] = None


class BaseInventoryOut(BaseModel):
    location: BaseLocationInfo
    data_label: str
    overall_status: str
    status_counts: Dict[str, int]
    last_updated: Optional[str] = None
    any_stale: bool
    stale_after_hours: float
    target_definition: str
    status_definitions: Dict[str, str]
    items: List[BaseInventoryItem]
    calculated_at: str


class BaseStatusOut(BaseModel):
    location_id: str
    overall_status: str
    critical_items: List[str]
    low_items: List[str]
    unknown_items: List[str]
    any_stale: bool


class FacilityInventoryOut(BaseModel):
    class_id: str
    class_name: str
    unit: str
    recorded_unit: str
    conversion_factor: Optional[float] = None
    on_hand: float
    reserved: float
    protected_minimum: float
    transferable: Optional[float] = None
    last_updated: Optional[str] = None
    freshness: str
    version: int


class FacilityOut(BaseModel):
    id: str
    code: str
    name: str
    facility_type: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    status: str
    is_synthetic: bool
    data_source: str
    notes: Optional[str] = None
    last_updated: Optional[str] = None
    any_stale: bool
    inventory: List[FacilityInventoryOut]


class CandidateOut(BaseModel):
    facility_id: str
    code: str
    name: str
    facility_type: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_synthetic: bool
    distance_km: Optional[float] = None
    distance_type: str
    eligible: bool
    reasons: List[str]
    unit: str
    recorded_unit: str
    conversion_factor: Optional[float] = None
    on_hand: Optional[float] = None
    reserved: Optional[float] = None
    protected_minimum: Optional[float] = None
    transferable: Optional[float] = None
    can_cover_full_shortage: bool
    last_updated: Optional[str] = None
    freshness: str
    facility_inventory_id: str
    facility_inventory_version: int
    role: str


class RecommendedLineOut(BaseModel):
    sequence: int
    facility_id: str
    code: str
    name: str
    latitude: float
    longitude: float
    quantity: float
    unit: str
    facility_quantity: float
    facility_unit: str
    distance_km: float
    distance_type: str
    transferable: float
    covers_full_shortage: bool
    rationale: str
    facility_inventory_id: str
    facility_inventory_version: int


class RecommendationOut(BaseModel):
    base: Dict[str, object]
    item: Dict[str, object]
    calculation: Dict[str, object]
    base_data: Dict[str, object]
    strategy: str
    strategy_description: str
    outcome: str
    preferred_facility_id: Optional[str] = None
    recommended: List[RecommendedLineOut]
    total_proposed: float
    remaining_shortage: float
    candidates: List[CandidateOut]
    facilities_without_item: int
    further_facilities_omitted: int
    search_radius_km: float
    stale_after_hours: float
    distance_type: str
    distance_note: str
    summary: str
    explanation: List[str]
    decision_support_note: str
    is_synthetic_data: bool
    existing_pending_proposal_id: Optional[str] = None
    stale_pending_proposal_id: Optional[str] = None
    calculated_at: str
    inventory_fingerprint: str
    fingerprint_components: Dict[str, str]


class VerifyOut(BaseModel):
    is_current: bool
    reasons: List[str]
    checked_at: str
    current_fingerprint: Optional[str] = None


class ProposalLineOut(BaseModel):
    sequence: int
    facility_id: str
    facility_name: str
    facility_code: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    quantity: float
    unit: str
    facility_quantity: float
    facility_unit: str
    distance_km: float
    distance_type: str
    rationale: Optional[str] = None


class LiveCheckOut(BaseModel):
    is_current: bool
    reasons: List[str]
    checked_at: str


class ProposalOut(BaseModel):
    id: str
    base_location_id: str
    base_name: str
    class_id: str
    class_name: str
    status: str
    strategy: str
    strategy_description: Optional[str] = None
    outcome: str
    unit: str
    shortage: float
    total_quantity: float
    remaining_shortage: float
    preferred_facility_id: Optional[str] = None
    explanation: Optional[str] = None
    inventory_fingerprint: str
    created_by: str
    created_at: Optional[str] = None
    decided_by: Optional[str] = None
    decided_at: Optional[str] = None
    received_at: Optional[str] = None
    status_reason: Optional[str] = None
    is_demo_workflow: bool
    lines: List[ProposalLineOut]
    live_check: Optional[LiveCheckOut] = None
