# Tactical Predictive Logistics System - API Reference (v1)

## Overview
The Predictive Logistics System exposes a robust, air-gapped RESTful API under `/api/v1` with consistent JSON structures, ISO-8601 UTC timestamps, strict role-based access control (RBAC), and standardized error handling.

Base URL: `http://localhost:8000/api/v1` (or relative path `/api/v1`)

---

## 1. Authentication & Security
The system uses stateless JWT bearer tokens signed with HS256.

### Standard Headers
```http
Authorization: Bearer <access_token>
Content-Type: application/json
```

### Standard Error Response Format
All errors across all routes follow a unified schema:
```json
{
  "error": "Descriptive human-readable explanation",
  "code": "ERROR_CODE_STRING",
  "detail": "Detailed diagnostics or field validation traces"
}
```
Standard codes: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `VALIDATION_ERROR`, `INTERNAL_SERVER_ERROR`.

---

## 2. Endpoints Catalog

### Auth Domain
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `POST` | `/auth/login` | Public | Authenticates username/password; returns JWT + role |
| `GET` | `/auth/me` | Any Authenticated | Returns current authenticated user profile & scope |

#### POST `/auth/login`
- **Request Body**:
```json
{
  "username": "planner",
  "password": "planner123"
}
```
- **Response** (`200 OK`):
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsIn...",
  "token_type": "bearer",
  "role": "planner",
  "username": "planner",
  "location_id": null
}
```

---

### Core Topology
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `GET` | `/locations` | Any Authenticated | Returns all supply nodes (depots, transit nodes, posts) |
| `GET` | `/locations/{id}` | Any Authenticated | Returns metadata for a single node |
| `GET` | `/locations/{id}/status` | Field Commander (own) / Planner / Admin | Live consolidated operational summary for location |

#### GET `/locations/post_alpha/status`
- **Response** (`200 OK`):
```json
{
  "location": {
    "id": "post_alpha",
    "name": "Forward Post Alpha",
    "type": "forward_post",
    "latitude": 34.612,
    "longitude": 78.194,
    "altitude_m": 4200.0,
    "strength": 120
  },
  "dos_summary": [
    {
      "class_id": "fuel_pol",
      "class_name": "Class III (Fuel & POL)",
      "current_stock": 3000.0,
      "daily_burn_rate": 145.0,
      "current_dos": 20.7,
      "required_reserve_days": 22.0,
      "severity": "CRITICAL"
    }
  ],
  "recent_alerts": []
}
```

---

### Inventory & Stock Levels
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `GET` | `/stock` | Any Authenticated | Query stock by `location_id` and/or `class_id` |
| `GET` | `/stock/history` | Any Authenticated | Historical consumption & stock level logs |
| `POST` | `/stock/manual` | Commander (own) / Admin | Log manual physical tank dip / count entry |

#### POST `/stock/manual`
- **Request Body**:
```json
{
  "location_id": "post_alpha",
  "class_id": "fuel_pol",
  "quantity": 3100.0,
  "remarks": "Manual dip stick measurement after snowfall"
}
```

---

### Predictive Demand Forecasting & Days of Supply (DoS)
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `GET` | `/dos` | Any Authenticated | System-wide DoS with lead time + SPOF risk rule |
| `GET` | `/dos/{location_id}` | Any Authenticated | Location-level DoS breakdown across all classes |
| `GET` | `/forecast` | Any Authenticated | Multi-day quantile forecast (P10/P50/P90) + SHAP |

#### GET `/forecast?location_id=post_alpha&class_id=fuel_pol&horizon_days=7`
- **Response** (`200 OK`):
```json
{
  "location_id": "post_alpha",
  "class_id": "fuel_pol",
  "model_version": "v1.2-xgb-residual",
  "confidence": "high",
  "forecast_points": [
    {
      "date": "2026-10-14",
      "p10": 132.4,
      "p50": 148.6,
      "p90": 172.1,
      "explanation": {
        "summary": "Fuel demand elevated due to sub-zero temperatures (-22°C) requiring 24/7 heating generators.",
        "factors": [
          {"name": "Ambient Temperature (-22°C)", "impact": "+18.2 L/day"},
          {"name": "Troop Strength (120 pers)", "impact": "+12.0 L/day"}
        ]
      }
    }
  ]
}
```

---

### Alerts Management
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `GET` | `/alerts` | Any Authenticated | Filter alerts by severity (`OK`, `WATCH`, `WARNING`, `CRITICAL`) |
| `POST` | `/alerts/{id}/ack` | Any Authenticated | Acknowledge alert with user signature |
| `GET` | `/alerts/summary` | Any Authenticated | High-level status matrix count by severity |

---

### Transportation Graph & Routing
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `GET` | `/routes/graph` | Any Authenticated | GeoJSON FeatureCollection of all road edges |
| `GET` | `/routes/risk` | Any Authenticated | Machine learning closure risk assessment for edges |
| `GET` | `/vehicles` | Any Authenticated | List all fleet vehicles, modes, and positions |
| `GET` | `/vehicles/{id}/track` | Any Authenticated | Vehicle live coordinates and telemetry trail |

---

### Movement Plans & Optimization (OR-Tools CVRP)
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `POST` | `/plan/generate` | Planner / Admin | Solves CVRP with multimodal fallback (Truck/Helo/Porter) |
| `GET` | `/plan` | Any Authenticated | List plans with pagination |
| `GET` | `/plan/{id}` | Any Authenticated | Full details including GeoJSON movement legs |
| `POST` | `/plan/{id}/approve`| Planner / Admin | Approves plan for immediate convoy dispatch |
| `POST` | `/plan/{id}/reject` | Planner / Admin | Rejects plan with notes |
| `PATCH` | `/plan/{id}` | Planner / Admin | Modifies legs, assigned vehicle, or quantities |

#### POST `/plan/generate`
- **Request Body**:
```json
{
  "target_locations": ["post_alpha"],
  "closed_edge_ids": ["edge_kestrel_pass"],
  "urgency_filter": "critical"
}
```
- **Response** (`200 OK`):
```json
{
  "id": "c1f7a18b-...",
  "status": "draft",
  "created_at": "2026-10-13T12:00:00Z",
  "legs": [
    {
      "from_location_id": "depot_base_1",
      "to_location_id": "post_alpha",
      "class_id": "fuel_pol",
      "quantity": 1800.0,
      "mode": "helicopter",
      "vehicle_id": "heli-util-01",
      "depart_time": "2026-10-13T14:00:00Z",
      "eta_time": "2026-10-13T15:30:00Z",
      "risk_score": 0.12
    }
  ]
}
```

---

### What-If Scenario Engine
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `POST` | `/scenario/run` | Planner / Admin | Runs isolated simulation in memory without DB writes |
| `GET` | `/scenario` | Planner / Admin | List past scenario runs |
| `GET` | `/scenario/{id}` | Planner / Admin | View scenario diff and simulated movement plan |
| `POST` | `/scenario/compare` | Planner / Admin | Compares baseline vs scenario or two scenarios side-by-side |

---

### Pre-Positioning Sizing Recommender
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `GET` | `/prepositioning` | Planner / Admin | Computes winter pre-positioning buffers sized to P90 demand |

---

### Operational Analytics
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `GET` | `/analytics/kpis` | Any Authenticated | Real-time command KPIs (<300ms response SLA) |
| `GET` | `/analytics/forecast-accuracy`| Any Authenticated | Historical MAPE & RMSE per supply class |
| `GET` | `/analytics/anomalies` | Any Authenticated | Isolation Forest consumption & tank pressure drops |

---

### Offline Field PWA Synchronization
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `POST` | `/sync/push` | Commander / Admin | Batched client actions with client UUID idempotency keys |
| `GET` | `/sync/pull` | Any Authenticated | Incremental delta pull since ISO timestamp |

---

### Demo Mode (Presentation & Judging)
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `POST` | `/demo/inject` | Any Authenticated | Injects blizzard road closure, fuel leak, cold snap, surge |
| `GET` | `/demo/status` | Any Authenticated | Queries active demo disruption state |
| `POST` | `/demo/reset` | Any Authenticated | Restores baseline deterministic seed in <5 seconds |

---

### System Health
| Method | Endpoint | Role Required | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Liveness probe returning `{"status": "healthy"}` |
| `GET` | `/api/v1/health/deep` | Public | Diagnostic readiness probe checking DB, MQTT, Models, Jobs |
