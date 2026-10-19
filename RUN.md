# 🚀 How to Run the Tactical Predictive Logistics System

This guide provides complete, step-by-step instructions to run, verify, and demonstrate the entire system.

---

## 🌐 Network & Port Topology

| Service | Container / Process | Host Port | Protocol / Purpose |
|---|---|---|---|
| **Frontend UI** | `army_logistics_frontend` | **`3000`** (or `5173` in Vite) | React 18 / TypeScript Web Dashboard |
| **Backend REST API** | `army_logistics_backend` | **`8001`** | FastAPI REST endpoints under `/api/v1` |
| **Backend WebSocket** | `army_logistics_backend` | **`8001`** | Real-time push feed at `/ws/live` & `/api/v1/ws/live` |
| **Swagger / OpenAPI** | `army_logistics_backend` | **`8001`** | Interactive API docs at `http://localhost:8001/docs` |
| **MQTT WebSockets** | `army_logistics_mqtt` | **`9002`** | Mosquitto MQTT over WebSockets |
| **MQTT Broker (TCP)** | `army_logistics_mqtt` | **`1883`** | Native Mosquitto IoT sensor telemetry channel |
| **PostgreSQL + PostGIS**| `army_logistics_db` | **`5433`** (mapped to 5432) | Primary geospatial database |

---

## 🔑 Default Credentials

| Role | Username | Password | Assigned Scope |
|---|---|---|---|
| **Logistics Planner** | `planner` | `planner123` | Full sector access, plan generation & approval, scenarios |
| **Field Commander** | `commander_alpha` | `alpha123` | Assigned to **Post Alpha (4,200m)**, manual stock dip, offline PWA |
| **Systems Admin** | `admin` | `admin123` | Full access, model retrain & rollback, config, audit trail |

---

## Method 1: Docker Compose (Recommended for Judges & Evaluators)

One command starts the entire stack with automatic networking, database migrations, and telemetry streaming:

```bash
docker compose up --build
```

### Accessing Services
- **Web Dashboard**: [http://localhost:3000](http://localhost:3000)
- **FastAPI Documentation**: [http://localhost:8001/docs](http://localhost:8001/docs)
- **OpenAPI JSON**: [http://localhost:8001/openapi.json](http://localhost:8001/openapi.json)
- **Health Check**: [http://localhost:8001/health](http://localhost:8001/health)
- **MQTT WebSockets**: `ws://localhost:9002`

### Stopping the Stack
```bash
docker compose down
```
To also purge database volumes for a clean fresh slate:
```bash
docker compose down -v
```

---

## Method 2: Local Standalone Development (Zero-Docker / Air-Gapped)

You can run the backend and frontend directly on your host operating system without Docker. The backend will automatically use the high-performance local SQLite database (`logistics.db`).

### Step 1: Backend Setup
> **Note**: Requires **Python 3.11** (recommended for binary wheel compatibility with OR-Tools, XGBoost, and Psycopg2).

```bash
# Navigate to backend directory
cd backend

# Create virtual environment with Python 3.11 (if not already created)
# On Windows (PowerShell):
py -3.11 -m venv .venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
# On macOS / Linux:
# python3.11 -m venv .venv
# source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Run the idempotent network seeder (2 depots, 3 transit nodes, 8 forward posts, 2 years history)
python -m app.db.seed

# Start the FastAPI server on port 8001
uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

### Step 2: Frontend Setup
In a new terminal:
```bash
cd frontend
npm install
npm run dev
```
Open [http://localhost:5173](http://localhost:5173). The frontend connects to backend on `http://localhost:8001` and MQTT WebSockets on `ws://localhost:9002`.

### Step 3: IoT Sensor Simulator (Optional Background Telemetry)
In a separate terminal:
```bash
python iot-simulator/simulator.py
```
This publishes simulated tank levels and GPS coordinates into MQTT and backend endpoints.

---

## 🧪 Running Automated Tests & Verification

### 1. Pytest Test Suite (19/19 Passing)
Tests business logic, the specification worked example, OR-Tools multimodal failover, RBAC, ingestion edge cases, and the end-to-end demo story:

```bash
python -m pytest backend/tests -v
```

### 2. End-to-End Smoke Test Runner
Runs an automated regression test covering all 21 REST endpoints and the demo story:

```bash
# Targeting a running server (checks port 8001 and 8000 automatically)
python scripts/smoke_test.py

# Standalone in-process test (runs without any background server needed)
python scripts/smoke_test.py --in-process

# On Linux / macOS / Git Bash
bash scripts/smoke_test.sh
```

---

## 🎬 Hackathon Demonstration Story (Click-Path)

Follow this deterministic sequence during evaluation:

1. **Dashboard Baseline**:
   - Log in as `planner` (`planner123`).
   - Notice the sector map is **green** with zero critical posts. Kestrel Pass is open.
   - Point out **Post Alpha** (4,200m altitude, 120 soldiers, 3,000 L kerosene, DoS ~20.7 days).

2. **Inject Blizzard Road Closure**:
   - Click **"Simulate Blizzard (Block Kestrel Pass)"** or trigger `POST /api/v1/demo/inject`:
     ```json
     {"event_type": "road_closure"}
     ```
   - **Result**: `edge_kestrel_pass` closes immediately. Required reserve jumps to 22 days ($12\text{d lead time} + 10\text{d expected closure}$).
   - Because DoS ($20.7\text{d}$) < Required Reserve ($22.0\text{d}$), **Post Alpha instantly flashes CRITICAL**!
   - A critical alert and WebSocket event are broadcast.

3. **Multimodal Failover Optimization**:
   - Open the **Movement Plans** tab.
   - Notice the system automatically generated an emergency draft plan.
   - Because the road pass is blocked, the solver automatically switched mode to **Tactical Helicopter / Mountain Porter Column**!

4. **What-If Scenario Modeling**:
   - Go to the **Scenario Simulator** tab.
   - Compare "Wait for thaw" vs "Immediate Helicopter Dispatch".
   - View the before-and-after KPI diff and stock burn acceleration.

5. **Approval**:
   - Click **"Approve Plan"**. The plan status transitions to `approved` and is stamped in the audit log.

6. **Instant Reset**:
   - Click **"Reset Simulation"** or trigger `POST /api/v1/demo/reset`.
   - The entire network returns to the clean baseline in **< 0.05 seconds** ($< 5.0\text{s}$ SLA).

---

## 🛠️ Troubleshooting & Common Questions

- **Port 8001 or 3000 already in use**:
  Check running processes (`netstat -ano | findstr 8001` on Windows or `lsof -i :8001` on Unix). Stop any conflicting containers with `docker compose down`.
- **Resetting the Database**:
  To reset the database cleanly at any time, run:
  ```bash
  python -m app.db.seed
  ```
- **MQTT Broker Connection Refused**:
  In standalone mode without Docker, start a local Mosquitto broker or run Docker Compose for the `mqtt` container:
  ```bash
  docker compose up mqtt -d
  ```
  The backend gracefully degrades if MQTT is offline and continues processing API requests without interruption.
