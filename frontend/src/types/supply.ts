// Types for the connected inventory network (/api/v1/supply). They mirror
// backend/app/schemas/supply.py; quantities are in the item's canonical unit.

export type InventoryStatus = 'sufficient' | 'low' | 'critical' | 'out_of_stock' | 'unknown';
export type Freshness = 'fresh' | 'stale';

export interface BaseInventoryItem {
  class_id: string;
  class_name: string;
  unit: string;
  divisible: boolean;
  has_reading: boolean;
  data_problem: string | null;
  on_hand: number | null;
  reserved: number | null;
  reserved_tracked: boolean;
  usable: number | null;
  target: number | null;
  target_days: number | null;
  confirmed_incoming: number;
  confirmed_incoming_proposal_ids: string[];
  shortage: number | null;
  status: InventoryStatus;
  dos_severity: string | null;
  dos_days: number | null;
  required_reserve_days: number | null;
  lead_time_days: number | null;
  expected_closure_days: number | null;
  daily_demand_p50: number | null;
  daily_demand_p90: number | null;
  forecast_method: string | null;
  forecast_horizon_days: number | null;
  dos_explanation: string | null;
  last_updated: string | null;
  age_hours: number | null;
  freshness: Freshness | null;
  source: string | null;
  pending_proposal_id: string | null;
}

export interface BaseInventory {
  location: {
    id: string;
    name: string;
    type: string;
    latitude: number;
    longitude: number;
    altitude_m: number | null;
    strength: number | null;
    storage_capacity: number | null;
  };
  data_label: string;
  overall_status: InventoryStatus;
  status_counts: Partial<Record<InventoryStatus, number>>;
  last_updated: string | null;
  any_stale: boolean;
  stale_after_hours: number;
  target_definition: string;
  status_definitions: Record<InventoryStatus, string>;
  items: BaseInventoryItem[];
  calculated_at: string;
}

export interface BaseStatus {
  location_id: string;
  overall_status: InventoryStatus;
  critical_items: string[];
  low_items: string[];
  unknown_items: string[];
  any_stale: boolean;
}

export interface FacilityInventoryRow {
  class_id: string;
  class_name: string;
  unit: string;
  recorded_unit: string;
  conversion_factor: number | null;
  on_hand: number;
  reserved: number;
  protected_minimum: number;
  transferable: number | null;
  last_updated: string | null;
  freshness: Freshness;
  version: number;
}

export interface SupplyFacility {
  id: string;
  code: string;
  name: string;
  facility_type: string;
  latitude: number | null;
  longitude: number | null;
  status: string;
  is_synthetic: boolean;
  data_source: string;
  notes: string | null;
  last_updated: string | null;
  any_stale: boolean;
  inventory: FacilityInventoryRow[];
}

export type CandidateRole = 'recommended' | 'alternative' | 'ineligible';

export interface SupplyCandidate {
  facility_id: string;
  code: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  is_synthetic: boolean;
  distance_km: number | null;
  distance_type: string;
  eligible: boolean;
  reasons: string[];
  unit: string;
  recorded_unit: string;
  conversion_factor: number | null;
  on_hand: number | null;
  reserved: number | null;
  protected_minimum: number | null;
  transferable: number | null;
  can_cover_full_shortage: boolean;
  last_updated: string | null;
  freshness: Freshness;
  role: CandidateRole;
}

export interface RecommendedLine {
  sequence: number;
  facility_id: string;
  code: string;
  name: string;
  latitude: number;
  longitude: number;
  quantity: number;
  unit: string;
  facility_quantity: number;
  facility_unit: string;
  distance_km: number;
  distance_type: string;
  transferable: number;
  covers_full_shortage: boolean;
  rationale: string;
}

export type SupplyOutcome = 'no_shortage' | 'unavailable' | 'full' | 'partial';

export interface Recommendation {
  base: { id: string; name: string; type: string; latitude: number; longitude: number };
  item: { class_id: string; class_name: string; unit: string; divisible: boolean };
  calculation: {
    on_hand: number;
    usable: number;
    target: number;
    target_days: number;
    daily_demand_p90: number;
    target_definition: string;
    confirmed_incoming: number;
    shortage: number;
    formula: string;
    status: InventoryStatus;
    forecast_method: string | null;
  };
  base_data: { last_updated: string | null; freshness: Freshness | null; age_hours: number | null; source: string | null; warning: string | null };
  strategy: string;
  strategy_description: string;
  outcome: SupplyOutcome;
  preferred_facility_id: string | null;
  recommended: RecommendedLine[];
  total_proposed: number;
  remaining_shortage: number;
  candidates: SupplyCandidate[];
  facilities_without_item: number;
  further_facilities_omitted: number;
  search_radius_km: number;
  stale_after_hours: number;
  distance_type: string;
  distance_note: string;
  summary: string;
  explanation: string[];
  decision_support_note: string;
  is_synthetic_data: boolean;
  existing_pending_proposal_id: string | null;
  stale_pending_proposal_id: string | null;
  calculated_at: string;
  inventory_fingerprint: string;
  fingerprint_components: Record<string, string>;
}

export type ProposalStatus = 'pending_approval' | 'approved' | 'received' | 'rejected' | 'cancelled' | 'stale';

export interface ProposalLine {
  sequence: number;
  facility_id: string;
  facility_name: string;
  facility_code: string | null;
  latitude: number | null;
  longitude: number | null;
  quantity: number;
  unit: string;
  facility_quantity: number;
  facility_unit: string;
  distance_km: number;
  distance_type: string;
  rationale: string | null;
}

export interface SupplyProposal {
  id: string;
  base_location_id: string;
  base_name: string;
  class_id: string;
  class_name: string;
  status: ProposalStatus;
  strategy: string;
  strategy_description: string | null;
  outcome: 'full' | 'partial';
  unit: string;
  shortage: number;
  total_quantity: number;
  remaining_shortage: number;
  preferred_facility_id: string | null;
  explanation: string | null;
  inventory_fingerprint: string;
  created_by: string;
  created_at: string | null;
  decided_by: string | null;
  decided_at: string | null;
  received_at: string | null;
  status_reason: string | null;
  is_demo_workflow: boolean;
  lines: ProposalLine[];
  live_check: { is_current: boolean; reasons: string[]; checked_at: string } | null;
}

export interface VerifyResult {
  is_current: boolean;
  reasons: string[];
  checked_at: string;
  current_fingerprint: string | null;
}

export type ProposalAction = 'approve' | 'reject' | 'cancel' | 'receive';
