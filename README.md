# 🛡️ Tactical Predictive Logistics Management System for Forward Formations

An integrated, demo-ready, AI-driven predictive logistics command and decision support platform engineered for remote, high-altitude, weather-disrupted forward defense formations.

---

## 📐 Architecture Pipeline

```mermaid
flowchart LR
    subgraph INGESTION["1. SENSE"]
        IOT[Simulated IoT Sensors\nTank Telemetry & GPS]
        WX[Meteorological Feed\nSnow & Temp]
    end

    subgraph FUSION["2. FUSE"]
        MQTT[Mosquitto Broker]
        DB[(PostgreSQL / PostGIS\n2-Year Consumption)]
    end

    subgraph PREDICTION["3. PREDICT"]
        XGB[XGBoost Quantile Forecast\nP10 / P50 / P90]
        SHAP[SHAP Feature Explainability]
        RISK[Road Disruption Classifier]
    end

    subgraph DECISION["4. PLAN & ACT"]
        DOS[Days of Supply Engine\nRisk-Weighted Reserve]
        VRP[OR-Tools Multi-Modal VRP\nFailover: Truck / Helo / Mule]
    end

    subgraph SIMULATION["5. SIMULATE & LEARN"]
        SIM[What-If Stress Engine\nPass Closure & Cold Waves]
        LOOP[Learning Loop & MAPE\nContinuous Retraining]
    end

    INGESTION --> MQTT --> DB
    WX --> DB
    DB --> PREDICTION
    PREDICTION --> DECISION
    DECISION --> SIM
    SIM --> LOOP
```

---

## 🗺️ Map-first operations workflow (new)

The landing screen is a full-size map of the synthetic demo bases. Nothing is selected and no
supply lines are drawn until you ask for them:

1. **Select a base** (click a marker, or search with ⌘/Ctrl+K). A panel opens with each item's
   usable stock, target, shortage, status, days of supply and the real forecast (method named,
   e.g. XGBoost for fuel, rule-based scales for rations/water).
2. **Find nearby supply.** The backend calculates the shortage (`target − usable − confirmed
   incoming`), evaluates synthetic canteens (reserved and protected stock excluded, units, data
   freshness, 150 km radius) and recommends the nearest canteen that can cover it, or a
   nearest-first combination, reporting any remaining shortage. Only the canteens and dashed
   straight-line connections of that result appear on the map.
3. **Compare alternatives** ("Use this canteen first") — the proposal is recalculated server-side.
4. **Submit for approval** → a planner approves (stock is *reserved*, nothing is moved) → *Record
   receipt (demo)* moves the reserved stock. Results go stale automatically if inventory changes.
5. **Clear supply view** removes the lines and canteen highlights but keeps the base open;
   closing the panel or selecting another base clears everything.

Base maps: Standard, Terrain, Satellite, Hybrid (real provider layers — see
[docs/MAP_PROVIDERS.md](docs/MAP_PROVIDERS.md)). Details of the calculations, policy and API:
[docs/SUPPLY_NETWORK.md](docs/SUPPLY_NETWORK.md). All other features (inventory, forecasting,
movement plans, scenarios, pre-positioning, analytics, admin, field commander view) are in the
left navigation. Progress and verification evidence: [PROJECT_STATUS.md](PROJECT_STATUS.md).

> **Data notice:** every location, inventory figure and canteen is synthetic demonstration data.
> Base names use public place names with approximate town coordinates, not installation
> locations; canteens are fictional.

---

## 🚀 Key Capabilities

1. **Quantile Demand Forecasting (XGBoost + Rule Scales + SHAP Explainability)**:
   - **Rations & Water**: Physiological rule scales dynamically adjusted for altitude lapse rate.
   - **Fuel / Heating Kerosene**: XGBoost non-linear regression factoring sub-zero cold waves, troop strength, operational tempo, and high-altitude efficiency loss.
   - **Quantile Bounds**: Outputs strict **P10 (optimistic)**, **P50 (median)**, and **P90 (conservative)** forecasts with plain-language SHAP driver summaries.
2. **Days of Supply (DoS) & Disruption Vulnerability Engine**:
   - Calculates operational endurance: `DoS = Current Stock / Daily Demand (P50)`.
   - **Critical Threshold Rule**: Flags `CRITICAL` when `DoS < lead_time_days + expected_closure_days (risk-weighted)`.
   - Protects isolated formations ahead of seasonal blizzard road cuts.
3. **Multimodal Routing & Allocation Optimizer (Google OR-Tools + NetworkX)**:
   - Evaluates dynamic terrain cost: travel time + road risk penalty.
   - **Automated Failover**: When single-point-of-failure mountain passes (e.g., Kestrel Pass) close, road convoys are automatically substituted with **Utility Helicopters (Mi-17/ALH)** or **High-Altitude Porter/Mule columns**.
4. **IoT Streaming & Anomaly Detection (Isolation Forest)**:
   - Live telemetry for fuel tank levels and vehicle GPS markers.
   - Flags sudden tank drops (bladder ruptures, pilferage) and surge consumption anomalies.
5. **What-If Scenario Simulator**:
   - Compares baseline vs. shock conditions (pass closures, convoy delays, -15°C cold waves, troop surges).
   - Side-by-side comparative views of delivery times, routes, and formations flipping to Critical.
6. **Pre-Positioning Stockpiling Recommender**:
   - Sizes forward depot stockpiles to P90 demand across total winter isolation windows.
7. **Offline-First Field Commander PWA**:
   - Big-button tactical view for post commanders (Maj. Singh, Post Alpha).
   - Local caching and offline queuing with automatic conflict resolution upon reconnection.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| **Backend API** | Python 3.11+, FastAPI, SQLAlchemy, Pydantic v2, Alembic |
| **Database** | PostgreSQL 16 with PostGIS (`logistics.db` SQLite fallback for zero-dependency local runs) |
| **Machine Learning** | XGBoost, SHAP, scikit-learn, pandas, numpy |
| **Optimization & GIS** | Google OR-Tools 9.x, NetworkX |
| **IoT & Telemetry** | Python Simulator, Eclipse Mosquitto MQTT, WebSockets |
| **Frontend UI** | React 19, TypeScript, Vite, Tailwind CSS, Leaflet (react-leaflet), Recharts, Lucide |
| **Map tiles** | Esri World Street Map / Topographic / Imagery / Reference layers by default (internet required; configurable via `VITE_MAP_*`) |
| **Infrastructure** | Docker Compose (`db`, `mqtt`, `backend`, `frontend`, `iot-simulator`) |

---

## 🔑 Default Credentials & Role Profiles

| Role | Username | Password | Mission Scope |
|---|---|---|---|
| **Logistics Planner** | `planner` | `planner123` | Full Sector Common Operating Picture, Routing, Plan Approval |
| **Field Commander** | `commander_alpha` | `alpha123` | Post Alpha (4,200m) Mobile PWA View, Offline Stock Reporting |
| **Systems Admin** | `admin` | `admin123` | Model Governance, MAPE Drift Tracking, Threshold Config, Audit |

---

## ⚡ Quickstart Guide

### Option A: One Command Docker Compose (Production Setup)
```bash
# Start full stack: Database (PostGIS), Mosquitto MQTT, Backend, IoT Simulator, and Frontend
docker compose up --build
```
- **Web Dashboard**: [http://localhost:3000](http://localhost:3000)
- **FastAPI OpenAPI Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **REST API v1 Base**: [http://localhost:8000/api/v1](http://localhost:8000/api/v1)
- **WebSocket Streaming**: `ws://localhost:8000/ws/live?token=<JWT>`
- **Mosquitto MQTT Broker**: `localhost:1883`

---

### Environment Variables Reference

| Variable | Default Value | Description |
|---|---|---|
| `DATABASE_URL` | `postgresql://postgres:postgres@db:5432/predictive_logistics` | Primary database URI. For local offline runs, fall back to `sqlite:///./logistics.db`. |
| `MQTT_BROKER_HOST` | `mqtt` (or `localhost`) | Mosquitto MQTT host for IoT sensor telemetry. |
| `MQTT_BROKER_PORT` | `1883` | MQTT port. |
| `SECRET_KEY` | `tactical-predictive-logistics-secret-key-national-hackathon-2026` | Cryptographic secret for signing JWT tokens. |
| `ALGORITHM` | `HS256` | JWT algorithm. |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `1440` | JWT expiration duration (24 hours). |
| `CORS_ORIGINS` | `["http://localhost:3000","http://localhost:5173"]` | Allowed CORS origins for the frontend app. |

---

### Option B: Local Standalone Development Run (Zero-Dependency)

#### 1. Backend & Data Seeding
```bash
# Set PYTHONPATH to include backend
cd backend

# Run idempotent database migration & seeding (PostGIS or SQLite)
python -m app.db.seed

# Run the test suite against a throw-away copy of the database (the tests reset demo data)
cp ../logistics.db /tmp/test.db && DATABASE_URL=sqlite:////tmp/test.db python -m pytest tests -q
# Current result: 61 passed, 8 failed. The 8 failures pre-date the map redesign: they expect
# the old demo dataset (post_alpha, edge_kestrel_pass). See PROJECT_STATUS.md.

# Run the automated end-to-end smoke test
python ../scripts/smoke_test.py --base-url http://localhost:8000

# Start FastAPI backend server with hot reloading
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

#### 2. Database Connection Guide
- **PostgreSQL in Docker**:
  ```bash
  psql -h localhost -p 5432 -U postgres -d predictive_logistics
  # Password: postgres
  ```
- **SQLite Local File**:
  The system automatically falls back to `logistics.db` located in the root repository folder if PostgreSQL is not reachable. You can query it directly with `sqlite3 logistics.db`.

#### 3. Re-Seeding the Network
The seeding script is completely idempotent:
```bash
python -m app.db.seed
```
This drops dynamic allocations, repopulates 2 Depots, 3 Transit Nodes, 8 Forward Posts, 2 years of daily weather & consumption records, vehicle fleets, and initial users (`planner`, `commander_alpha`, `admin`).

#### 4. Troubleshooting & FAQ
- **Port 5432 or 8000 already in use**:
  Check running services (`netstat -ano | findstr 8000` or `docker ps`). If a local Postgres or web server is running, change host ports in `docker-compose.yml`.
- **Alembic database revision conflicts**:
  Run `alembic stamp head` from within the `backend/` directory to sync migration pointers.
- **Air-gapped operation**:
  All ML models (rule scales, XGBoost, Isolation Forest) and routing graphs are self-contained. **Map tiles are not**: the default base maps are internet tile services. For an air-gapped deployment, point `VITE_MAP_STANDARD_URL` at an internal tile server and hide the other layers with `VITE_MAP_DISABLED_LAYERS` (see [docs/MAP_PROVIDERS.md](docs/MAP_PROVIDERS.md)).

---

## 🎬 Step-by-Step Demo Walkthrough Script

> **Known issue (pre-existing):** scenes 1–4 and 6 below were written for an earlier demo dataset
> (Post Alpha, Kestrel Pass, Post Delta). The current seed has different locations, so the
> blizzard and fuel-leak injections target ids that no longer exist. Use the map-first workflow
> above for the supply demo; see PROJECT_STATUS.md for details.

### Scene 1: The Tactical Sector Common Operating Picture (COP)
1. Navigate to the login screen and click **"Col. R. Sharma (Logistics Planner)"**.
2. Examine the **Tactical Map (COP)**:
   - Notice the connected graph of 2 Depots, 3 Transit Nodes, and 8 Forward Posts at 2,500m–5,000m altitudes.
   - Inspect **Post Alpha** (4,200m, 120 personnel). Initial kerosene stock is 3,000 L (demand ~145 L/day -> ~21 days DoS). Access road is Kestrel Pass (`edge_kestrel_pass`).
   - Notice vehicles (Heavy Stallion 6x6s, Helicopters, Porter columns) streaming GPS telemetry.

### Scene 2: The Blizzard Disruption & DoS Critical Trigger
1. In the top action bar, click **"Simulate Blizzard (Block Kestrel Pass)"**.
2. **What Happens**:
   - `edge_kestrel_pass` status turns to `closed` (red dashed line on the map).
   - Expected closure duration jumps to 10 days; required reserve jumps to `12 + 10 = 22 days`.
   - Since Post Alpha DoS (~20.7 days) < 22 days, **Post Alpha immediately turns CRITICAL (flashing crimson)**!
   - A critical alert is broadcast in real time across WebSockets.

### Scene 3: Multimodal Failover Movement Plan (OR-Tools)
1. Click **"Generate Movement Plan"** (or open the **Movement Plans** tab).
2. Inspect the generated plan:
   - Notice that the optimizer detects that the road to Post Alpha is blocked.
   - The system **automatically fails over to Air (Utility Helicopter)** or **High-Altitude Porter Column**!
   - Click **"Authorize & Approve Plan"** as Col. Sharma. An audit log entry is recorded with timestamp and digital signature.

### Scene 4: Anomaly Detection (Fuel Leak at Post Delta)
1. In the top action bar, click **"Inject Fuel Leak (Post Delta)"**.
2. **What Happens**:
   - Post Delta kerosene drops by 65%.
   - The **Isolation Forest anomaly detector** flags an emergency alert: *"Sudden drop in Kerosene level... Suspected fuel bladder rupture."*

### Scene 5: What-If Scenario Stress Testing
1. Navigate to the **What-If Simulator** tab.
2. Set a **-15°C cold wave**, a **25% troop reinforcement surge**, and a **5-day convoy delay**.
3. Click **"Run Tactical Simulation"**.
4. Review the before-and-after comparison view showing delivery transit time increases, risk score updates, and formations that breach minimum safety reserves.

### Scene 6: Field Commander Offline PWA
1. Log out and click **"Maj. V. Singh (Field Commander)"**.
2. You enter the touch-optimized mobile PWA for Post Alpha.
3. Toggle offline mode in browser developer tools (or click offline toggle).
4. Enter a physical inventory count of `2,800 L` and click **"Submit Inventory Report"**.
5. Notice the **"Offline buffer"** indicator. Reconnect to see automatic sync and queue flush with conflict handling.

---

## 🧪 Unit & Integration Test Coverage

The test suite covers all critical business rules:
- `test_dos_worked_example_and_critical_flag`: Validates the exact worked example (stock 3,000 L, demand 145 L/day, lead time 12d, closure 10d -> required 22d -> CRITICAL).
- `test_demand_forecast_and_shap`: Validates monotonic quantiles ($P10 \le P50 \le P90$) and plain-language SHAP explanations.
- `test_routing_optimizer_and_closure_failover`: Validates multimodal failover to air/porter when passes close.
- `test_api.py`: Validates all REST endpoints, RBAC permissions, and approval flows.

Run tests:
```bash
python -m pytest backend/tests -v
```

---

## 🔒 Security & Air-Gapped Operation
- **Air-Gapped Ready (except map tiles)**: Models and scripts run self-contained; the default map tiles come from internet tile services unless an internal tile server is configured.
- **RBAC & Cryptography**: Password hashing via Bcrypt, JWT authentication, and fine-grained endpoint authorization guards.
- **Auditing**: Every approval, stock adjustment, and alert acknowledgment writes to an immutable database audit log.
