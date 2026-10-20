export type SupplyClassId = 'fuel_pol' | 'rations' | 'water' | 'medical' | 'ammo' | 'spares';

export interface LocationItem {
  id: string;
  name: string;
  code: string;
  type: 'depot' | 'transit_node' | 'forward_post';
  latitude: number;
  longitude: number;
  altitude_m: number;
  strength: number;
  storage_capacity: number;
  is_active: boolean;
  notes?: string;
}

export interface DoSItem {
  location_id: string;
  location_name: string;
  location_type: string;
  altitude_m: number;
  class_id: string;
  class_name: string;
  current_stock: number;
  daily_burn_rate: number;
  dos_p50: number;
  dos_p10: number;
  dos_p90: number;
  required_reserve_days: number;
  lead_time_days: number;
  deficit_days: number;
  severity: 'OK' | 'WATCH' | 'WARNING' | 'CRITICAL';
  unit: string;
}

export interface DoSSummary {
  total_locations: number;
  critical_count: number;
  warning_count: number;
  watch_count: number;
  ok_count: number;
  items: DoSItem[];
}

export interface RoadEdge {
  id: string;
  name: string;
  edge_id?: string;
  edge_name?: string;
  from_node: string;
  to_node: string;
  length_km: number;
  distance_km?: number;
  status: 'open' | 'restricted' | 'closed';
  risk_score: number;
  transit_time_hrs?: number;
  base_transit_time_hrs?: number;
  hazard_type?: string;
  pass_altitude_m?: number;
  winter_closure_probable?: boolean;
  geom_geojson?: string;
}

export interface FleetVehicle {
  id: string;
  name: string;
  type: string;
  capacity_kg: number;
  status: 'available' | 'in_transit' | 'maintenance' | 'delayed' | 'moving' | 'idle';
  current_lat?: number;
  current_lng?: number;
  assigned_route_id?: string;
  fuel_burn_rate_l_hr?: number;
}

export interface OperationalAlert {
  id: string;
  location_id?: string;
  location_name?: string;
  class_id?: string;
  /** backend field name */
  type: string;
  /** legacy alias kept for older components */
  alert_type?: string;
  severity: 'CRITICAL' | 'WARNING' | 'WATCH' | 'OK' | 'INFO';
  message: string;
  reason?: string | null;
  recommended_action?: string | null;
  is_acknowledged: boolean;
  acknowledged_by?: string;
  created_at: string;
}

export interface MovementPlan {
  id: string;
  status: 'draft' | 'approved' | 'in_transit' | 'completed';
  created_at: string;
  approved_by?: string;
  approved_at?: string;
  total_tonnage: number;
  items: Array<{
    origin_name: string;
    destination_name: string;
    class_name: string;
    quantity: number;
    unit: string;
    mode: string;
    eta_hours: number;
  }>;
}

export type MapTileMode = 'dark' | 'topo' | 'satellite' | 'terrain' | 'map';
