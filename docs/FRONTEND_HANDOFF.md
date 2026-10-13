# Tactical Predictive Logistics System - Frontend Handoff Guide

## 1. Overview & Connection Info
This document provides frontend engineers with everything needed to build, wire, and deploy the user interface.

- **Backend REST Base URL**: `http://localhost:8000/api/v1`
- **Swagger Documentation**: `http://localhost:8000/docs`
- **OpenAPI Schema**: `http://localhost:8000/openapi.json` (also saved locally at `docs/openapi.json`)
- **WebSocket Streaming URL**: `ws://localhost:8000/ws/live?token=<JWT_TOKEN>`

---

## 2. Authentication & Authorization

### Roles & Access Boundaries
| Role | Default Credentials | Permissions Scope |
|---|---|---|
| **Planner** | `planner` / `planner123` | Read all locations; generate, edit, approve plans; run and compare scenarios; pre-positioning. |
| **Field Commander** | `commander_alpha` / `alpha123` | Read own assigned forward post (`post_alpha`), submit manual stock entries, access offline sync. Restricted from other posts (403). |
| **Admin** | `admin` / `admin123` | Full system access; model retrain and rollback; system config parameters; audit trail. |

### Axios / Fetch Setup
Store the token in `sessionStorage` or secure memory.
```typescript
import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:8000/api/v1',
  timeout: 10000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Global error interceptor matching backend {error, code, detail} format
api.interceptors.response.use(
  (res) => res,
  (err) => {
    const errorPayload = err.response?.data || {
      error: 'Network connectivity error',
      code: 'NETWORK_ERROR',
      detail: err.message
    };
    return Promise.reject(errorPayload);
  }
);
```

---

## 3. Real-Time WebSocket Feed (`/ws/live`)
Connect with the user's JWT token query parameter: `ws://localhost:8000/ws/live?token=${token}`.

### Connection Architecture
1. Auto-reconnect with exponential backoff (1s, 2s, 5s).
2. Heartbeat: Backend maintains connection; client may send `{"type": "PING"}` and will receive `{"type": "PONG"}`.
3. Message structure:
```json
{
  "type": "EVENT_TYPE_STRING",
  "data": { ... }
}
```

### Event Payloads

#### `STOCK_UPDATE`
Fired when IoT sensor or manual dip updates inventory.
```json
{
  "type": "STOCK_UPDATE",
  "data": {
    "location_id": "post_alpha",
    "class_id": "fuel_pol",
    "quantity": 3050.0,
    "timestamp": "2026-10-13T12:04:10Z",
    "source": "iot"
  }
}
```

#### `DOS_UPDATE`
Fired whenever Days of Supply is recomputed.
```json
{
  "type": "DOS_UPDATE",
  "data": {
    "location_id": "post_alpha",
    "class_id": "fuel_pol",
    "current_dos": 20.7,
    "required_reserve_days": 22.0,
    "severity": "CRITICAL"
  }
}
```

#### `ALERT_CREATED`
Fired when a new operational alert is raised.
```json
{
  "type": "ALERT_CREATED",
  "data": {
    "id": 104,
    "severity": "CRITICAL",
    "type": "ROAD_CLOSURE",
    "location_id": "post_alpha",
    "message": "CRITICAL: Kestrel Pass closed due to blizzard. Fuel DoS < Required Reserve.",
    "recommended_action": "Emergency resupply required via Tactical Helicopter or Mountain Porter."
  }
}
```

#### `ROAD_STATUS_CHANGE`
Fired when a road edge is blocked or reopened.
```json
{
  "type": "ROAD_STATUS_CHANGE",
  "data": {
    "edge_id": "edge_kestrel_pass",
    "status": "closed",
    "risk_score": 0.95
  }
}
```

#### `VEHICLE_POSITION`
Fired on vehicle GPS telemetry pings.
```json
{
  "type": "VEHICLE_POSITION",
  "data": {
    "vehicle_id": "trk-hvy-01",
    "lat": 34.331,
    "lng": 77.854,
    "speed_kph": 38.5,
    "heading": 45.0
  }
}
```

---

## 4. TypeScript Interfaces

```typescript
export type LocationType = 'depot' | 'transit_node' | 'forward_post';
export type AlertSeverity = 'OK' | 'WATCH' | 'WARNING' | 'CRITICAL';
export type TransportMode = 'truck' | 'helicopter' | 'mule_porter';

export interface Location {
  id: string;
  name: string;
  type: LocationType;
  latitude: number;
  longitude: number;
  altitude_m: number;
  strength: number;
}

export interface DoSItem {
  location_id: string;
  location_name: string;
  altitude_m: number;
  strength: number;
  class_id: string;
  class_name: string;
  current_stock: number;
  unit: string;
  burn_rate_per_day: number;
  current_dos: number;
  lead_time_days: number;
  expected_closure_days: number;
  required_reserve_days: number;
  severity: AlertSeverity;
  status_reason: string;
  recommended_resupply_qty: number;
}

export interface ForecastPoint {
  date: string;
  p10: number;
  p50: number;
  p90: number;
  explanation: {
    summary: string;
    factors: Array<{ name: string; impact: string }>;
  };
}

export interface Alert {
  id: number;
  severity: AlertSeverity;
  type: string;
  location_id: string;
  message: string;
  reason?: string;
  recommended_action?: string;
  created_at: string;
  is_acknowledged: boolean;
  acknowledged_by?: string;
}

export interface PlanLeg {
  id: string;
  plan_id: string;
  from_location_id: string;
  to_location_id: string;
  class_id: string;
  quantity: number;
  mode: TransportMode;
  vehicle_id?: string;
  depart_time?: string;
  eta_time?: string;
  risk_score: number;
  geom_geojson?: any;
}

export interface MovementPlan {
  id: string;
  status: 'draft' | 'approved' | 'in_transit' | 'completed' | 'rejected';
  created_at: string;
  created_by?: string;
  approved_by?: string;
  notes?: string;
  legs: PlanLeg[];
}

export interface ScenarioComparison {
  baseline_critical_count: number;
  scenario_critical_count: number;
  newly_critical_posts: string[];
  delta_stock_burn_pct: number;
  recommended_mode_shift: Array<{
    to: string;
    mode: TransportMode;
    quantity: number;
  }>;
}

export interface PrepositioningRecommendation {
  location_id: string;
  location_name: string;
  altitude_m: number;
  class_id: string;
  class_name: string;
  unit: string;
  recommended_preposition_qty: number;
  baseline_p90_daily: number;
  isolated_duration_days: number;
  storage_capacity_liters_or_kg: number;
  risk_level: string;
}

export interface CommandKPIs {
  critical_location_count: number;
  warning_location_count: number;
  average_dos_days: number;
  pending_plans_count: number;
  active_convoys_count: number;
  model_mape_overall_pct: number;
}
```

---

## 5. Screen-by-Screen Endpoint Wiring

### 1. Tactical Command Dashboard
- `GET /api/v1/analytics/kpis`: Top metric ribbon (Critical count, Average DoS, Pending Plans, Active Convoys).
- `GET /api/v1/routes/graph`: Map layer rendering GeoJSON edges (styled green for open, red for closed).
- `GET /api/v1/locations`: Map pins for Depots, Transit Nodes, and Forward Posts.
- `GET /api/v1/dos`: Feeds the main table with filter tabs (`All`, `Critical Only`, `By Class`).
- `GET /api/v1/alerts`: Drawer list of active warnings.

### 2. Location Detail Screen (`/locations/:id`)
- `GET /api/v1/locations/{id}/status`: Header stats (Altitude, Personnel Strength, Supply Status).
- `GET /api/v1/stock?location_id={id}`: Current tank & inventory levels.
- `GET /api/v1/forecast?location_id={id}&class_id=fuel_pol`: Interactive chart with P10/P50/P90 ribbons + SHAP explainability card.
- `POST /api/v1/stock/manual`: Modal to submit manual physical dip reading.

### 3. Movement Plans & Route Optimizer (`/plans`)
- `GET /api/v1/plan`: Paginated table of draft and approved plans.
- `GET /api/v1/plan/{id}`: Map view of convoy route with colored mode badges (`Truck` 🚛, `Helicopter` 🚁, `Porter` 🧗).
- `POST /api/v1/plan/generate`: "Generate Auto Resupply" button.
- `POST /api/v1/plan/{id}/approve`: "Approve & Dispatch" button.

### 4. What-If Scenario Sandbox (`/scenarios`)
- Sliders/Inputs: Road closure toggles, Temperature drop slider (-5°C to -30°C), Troop surge (+10% to +100%), Convoy delay days.
- `POST /api/v1/scenario/run`: Runs simulation in memory.
- `POST /api/v1/scenario/compare`: Side-by-side comparison cards (Baseline vs Disrupted, newly critical posts, mode shifts).

### 5. Pre-Positioning Sizing (`/prepositioning`)
- `GET /api/v1/prepositioning?horizon_weeks=12`: Generates winter buffer allocations based on P90 demand and pass closure risks.

### 6. Field Commander PWA (Offline Sync)
- Uses IndexedDB locally.
- When offline: actions are queued with a UUID `idempotency_key`.
- When online:
  - `POST /api/v1/sync/push`: Sends queued actions.
  - `GET /api/v1/sync/pull?since={last_sync_timestamp}`: Pulls latest stock and alerts.

---

## 6. Official Demonstration Story Click-Path (Hackathon Pitch)

1. **Dashboard Baseline**:
   - Open dashboard. Point out that the system is mostly green (zero critical posts, Kestrel Pass is open).
2. **Disruption Injection**:
   - Trigger `POST /api/v1/demo/inject` with `event_type: "road_closure"`.
   - Show instantaneous response: Road edge turns red on the map, Post Alpha flashes **CRITICAL** (DoS 20.7d < Required 22.0d), and an emergency alert appears.
3. **Automated Optimizer Response**:
   - Navigate to Movement Plans. Show that an emergency draft plan was automatically synthesized!
   - Highlight that because Kestrel Pass road is blocked, the solver automatically switched mode to **Tactical Helicopter / Mountain Porter Column**!
4. **Scenario Sandbox**:
   - Open Scenario Comparison: show "Wait for thaw" vs "Dispatch Air Column now".
5. **Approval**:
   - Click "Approve & Dispatch". Plan status updates to `approved`.
6. **Instant Reset**:
   - Click "Reset Demo" (`POST /api/v1/demo/reset`). Within milliseconds, the entire system returns to baseline state.
