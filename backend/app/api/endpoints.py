import json
from typing import List, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import verify_password, create_access_token
from app.core.deps import get_current_user, require_role
from app.models.models import (
    User, Location, SupplyClass, StockLevel, RoadEdge, Vehicle,
    Forecast, Alert, MovementPlan, PlanLeg, Scenario, SystemConfig, AuditLog
)
from app.schemas.schemas import (
    LoginRequest, Token, UserOut, LocationOut, SupplyClassOut,
    StockLevelOut, StockManualCreate, ForecastOut, ForecastPoint,
    DoSItemOut, DoSResponse, AlertOut, AlertAckRequest,
    RoadEdgeOut, RoadStatusUpdate, VehicleOut, MovementPlanOut,
    PlanGenerateRequest, ScenarioRunRequest, ScenarioOut,
    PrepositioningResponse, ForecastAccuracyOut, SystemConfigOut
)
from app.services.dos_engine import dos_engine
from app.services.scenario_engine import scenario_engine
from app.services.prepositioning import prepositioning_engine
from app.services.learning_loop import learning_loop
from app.services.anomaly_detector import anomaly_detector
from app.ml.forecast_models import forecaster
from app.ml.road_risk_model import road_predictor
from app.optimizer.routing_optimizer import routing_optimizer
from app.websocket.manager import ws_manager

router = APIRouter()

# ----------------- AUTH -----------------
@router.post("/auth/login", response_model=Token)
def login(creds: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == creds.username).first()
    if not user or not verify_password(creds.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password"
        )
    token = create_access_token(subject=user.username, role=user.role, location_id=user.location_id)
    return Token(
        access_token=token,
        role=user.role,
        username=user.username,
        name=user.name,
        location_id=user.location_id
    )

@router.get("/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user

# ----------------- LOCATIONS -----------------
@router.get("/locations", response_model=List[LocationOut])
def get_locations(db: Session = Depends(get_db)):
    return db.query(Location).all()

@router.get("/locations/{loc_id}/status")
def get_location_status(loc_id: str, db: Session = Depends(get_db)):
    loc = db.query(Location).filter(Location.id == loc_id).first()
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    
    all_dos = dos_engine.calculate_dos_for_all(db=db)
    loc_dos = [item for item in all_dos if item["location_id"] == loc_id]
    recent_alerts = db.query(Alert).filter(Alert.location_id == loc_id).order_by(Alert.created_at.desc()).limit(10).all()
    
    worst_severity = "OK"
    for item in loc_dos:
        sev = item["severity"]
        if sev == "CRITICAL":
            worst_severity = "CRITICAL"
            break
        elif sev == "WARNING" and worst_severity != "CRITICAL":
            worst_severity = "WARNING"
        elif sev == "WATCH" and worst_severity not in ["CRITICAL", "WARNING"]:
            worst_severity = "WATCH"

    return {
        "location": LocationOut.from_orm(loc),
        "worst_severity": worst_severity,
        "dos_summary": loc_dos,
        "alerts": [AlertOut.from_orm(a) for a in recent_alerts]
    }

# ----------------- SUPPLY CLASSES -----------------
@router.get("/supply-classes", response_model=List[SupplyClassOut])
def get_supply_classes(db: Session = Depends(get_db)):
    return db.query(SupplyClass).all()

# ----------------- STOCKS -----------------
@router.get("/stock", response_model=List[StockLevelOut])
def get_stock(
    location_id: Optional[str] = None,
    class_id: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(StockLevel)
    if location_id:
        query = query.filter(StockLevel.location_id == location_id)
    if class_id:
        query = query.filter(StockLevel.class_id == class_id)
    return query.order_by(StockLevel.timestamp.desc()).limit(100).all()

@router.post("/stock/manual", response_model=StockLevelOut)
async def post_stock_manual(
    stock_in: StockManualCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    entry = StockLevel(
        location_id=stock_in.location_id,
        class_id=stock_in.class_id,
        quantity=stock_in.quantity,
        timestamp=datetime.utcnow(),
        source="manual"
    )
    db.add(entry)
    
    # Audit log
    audit = AuditLog(
        user=current_user.username,
        action="MANUAL_STOCK_UPDATE",
        timestamp=datetime.utcnow(),
        details_json={"location_id": stock_in.location_id, "class_id": stock_in.class_id, "quantity": stock_in.quantity}
    )
    db.add(audit)
    db.commit()
    db.refresh(entry)

    # Trigger anomaly check & broadcast update
    anomaly_detector.scan_for_anomalies(db)
    await ws_manager.broadcast({
        "type": "STOCK_UPDATE",
        "data": {
            "location_id": entry.location_id,
            "class_id": entry.class_id,
            "quantity": entry.quantity,
            "timestamp": entry.timestamp.isoformat()
        }
    })

    return entry

# ----------------- FORECAST -----------------
@router.get("/forecast", response_model=ForecastOut)
def get_forecast(
    location_id: str,
    class_id: str,
    horizon_days: int = 14,
    db: Session = Depends(get_db)
):
    loc = db.query(Location).filter(Location.id == location_id).first()
    sc = db.query(SupplyClass).filter(SupplyClass.id == class_id).first()
    if not loc or not sc:
        raise HTTPException(status_code=404, detail="Location or Supply Class not found")

    pts = forecaster.forecast_demand(
        db=db,
        location_id=location_id,
        class_id=class_id,
        horizon_days=horizon_days
    )
    forecast_points = [
        ForecastPoint(
            date=p["date"],
            p10=p["p10"],
            p50=p["p50"],
            p90=p["p90"],
            explanation=p["explanation"]
        )
        for p in pts
    ]

    return ForecastOut(
        location_id=loc.id,
        location_name=loc.name,
        class_id=sc.id,
        class_name=sc.name,
        unit=sc.unit,
        forecast_points=forecast_points,
        model_version=learning_loop.current_model_version
    )

# ----------------- DAYS OF SUPPLY (DoS) -----------------
@router.get("/dos", response_model=DoSResponse)
def get_dos(db: Session = Depends(get_db)):
    items = dos_engine.calculate_dos_for_all(db=db)
    
    crit = sum(1 for i in items if i["severity"] == "CRITICAL")
    warn = sum(1 for i in items if i["severity"] == "WARNING")
    watch = sum(1 for i in items if i["severity"] == "WATCH")
    ok = sum(1 for i in items if i["severity"] == "OK")
    loc_count = len(set(i["location_id"] for i in items))

    return DoSResponse(
        total_locations=loc_count,
        critical_count=crit,
        warning_count=warn,
        watch_count=watch,
        ok_count=ok,
        items=items
    )

# ----------------- ALERTS -----------------
@router.get("/alerts", response_model=List[AlertOut])
def get_alerts(
    unacknowledged_only: bool = False,
    severity: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Alert)
    if unacknowledged_only:
        query = query.filter(Alert.is_acknowledged == False)
    if severity:
        query = query.filter(Alert.severity == severity)
    return query.order_by(Alert.created_at.desc()).all()

@router.post("/alerts/{alert_id}/ack", response_model=AlertOut)
async def ack_alert(
    alert_id: str,
    ack_req: Optional[AlertAckRequest] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    
    ack_by = current_user.name
    alert.is_acknowledged = True
    alert.acknowledged_by = ack_by
    
    audit = AuditLog(
        user=current_user.username,
        action="ALERT_ACKNOWLEDGED",
        timestamp=datetime.utcnow(),
        details_json={"alert_id": alert_id, "message": alert.message}
    )
    db.add(audit)
    db.commit()
    db.refresh(alert)

    await ws_manager.broadcast({
        "type": "ALERT_ACK",
        "data": {"alert_id": alert.id, "acknowledged_by": ack_by}
    })

    return alert

# ----------------- ROUTES & VEHICLES -----------------
@router.get("/routes/risk", response_model=List[RoadEdgeOut])
def get_road_edges(db: Session = Depends(get_db)):
    return db.query(RoadEdge).all()

@router.post("/routes/{edge_id}/status")
async def update_road_status(
    edge_id: str,
    update: RoadStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    edge = db.query(RoadEdge).filter(RoadEdge.id == edge_id).first()
    if not edge:
        raise HTTPException(status_code=404, detail="Road edge not found")
    
    edge.status = update.status
    if update.risk_score is not None:
        edge.risk_score = update.risk_score
    elif update.status == "closed":
        edge.risk_score = 0.95
    elif update.status == "open":
        edge.risk_score = 0.15

    db.commit()
    db.refresh(edge)

    # Broadcast road update
    await ws_manager.broadcast({
        "type": "ROAD_STATUS_UPDATE",
        "data": {"edge_id": edge.id, "status": edge.status, "risk_score": edge.risk_score}
    })

    return {"message": f"Road {edge.id} status updated to {edge.status}", "edge": RoadEdgeOut.from_orm(edge)}

@router.get("/vehicles", response_model=List[VehicleOut])
def get_vehicles(db: Session = Depends(get_db)):
    return db.query(Vehicle).all()

# ----------------- MOVEMENT PLANS -----------------
@router.post("/plan/generate", response_model=MovementPlanOut)
def generate_plan(
    req: PlanGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    plan = routing_optimizer.generate_movement_plan(
        db=db,
        target_locations=req.target_locations,
        urgency_filter=req.urgency_filter or "all"
    )
    return plan

@router.get("/plans", response_model=List[MovementPlanOut])
def list_plans(db: Session = Depends(get_db)):
    return db.query(MovementPlan).order_by(MovementPlan.created_at.desc()).all()

@router.get("/plan/{plan_id}", response_model=MovementPlanOut)
def get_plan(plan_id: str, db: Session = Depends(get_db)):
    plan = db.query(MovementPlan).filter(MovementPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    return plan

@router.post("/plan/{plan_id}/approve", response_model=MovementPlanOut)
async def approve_plan(
    plan_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    plan = db.query(MovementPlan).filter(MovementPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    
    plan.status = "approved"
    plan.approved_by = current_user.name
    plan.approved_at = datetime.utcnow()
    
    audit = AuditLog(
        user=current_user.username,
        action="MOVEMENT_PLAN_APPROVED",
        timestamp=datetime.utcnow(),
        details_json={"plan_id": plan_id, "legs_count": len(plan.legs)}
    )
    db.add(audit)
    db.commit()
    db.refresh(plan)

    await ws_manager.broadcast({
        "type": "PLAN_APPROVED",
        "data": {"plan_id": plan.id, "approved_by": plan.approved_by}
    })

    return plan

# ----------------- SCENARIOS -----------------
@router.post("/scenario/run", response_model=ScenarioOut)
def run_scenario(
    req: ScenarioRunRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    sc = scenario_engine.run_scenario(
        db=db,
        name=req.name,
        closed_edge_ids=req.closed_edge_ids,
        strength_multiplier_pct=req.strength_multiplier_pct,
        convoy_delay_days=req.convoy_delay_days,
        temp_drop_c=req.temp_drop_c,
        disabled_modes=req.disabled_modes
    )
    return ScenarioOut(
        id=sc.id,
        name=sc.name,
        params=sc.params_json,
        results=sc.result_json,
        created_at=sc.created_at
    )

@router.get("/scenarios", response_model=List[ScenarioOut])
def list_scenarios(db: Session = Depends(get_db)):
    scenarios = db.query(Scenario).order_by(Scenario.created_at.desc()).all()
    return [
        ScenarioOut(
            id=s.id,
            name=s.name,
            params=s.params_json,
            results=s.result_json,
            created_at=s.created_at
        )
        for s in scenarios
    ]

# ----------------- PRE-POSITIONING -----------------
@router.get("/prepositioning", response_model=PrepositioningResponse)
def get_prepositioning(horizon_weeks: int = 12, db: Session = Depends(get_db)):
    recs = prepositioning_engine.generate_recommendations(db=db, horizon_weeks=horizon_weeks)
    return PrepositioningResponse(
        planning_horizon_weeks=horizon_weeks,
        recommendations=recs
    )

# ----------------- ANALYTICS & LEARNING LOOP -----------------
@router.get("/analytics/forecast-accuracy", response_model=List[ForecastAccuracyOut])
def get_forecast_accuracy(db: Session = Depends(get_db)):
    return learning_loop.calculate_accuracy_metrics(db=db)

@router.post("/models/retrain")
def retrain_models(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    res = learning_loop.retrain_models(db=db)
    return res

# ----------------- SYSTEM CONFIG & AUDIT -----------------
@router.get("/config", response_model=List[SystemConfigOut])
def get_system_config(db: Session = Depends(get_db)):
    return db.query(SystemConfig).all()

@router.get("/audit-logs")
def get_audit_logs(db: Session = Depends(get_db)):
    return db.query(AuditLog).order_by(AuditLog.timestamp.desc()).limit(100).all()

# ----------------- DEMO EVENT INJECTIONS -----------------
@router.post("/simulation/inject-road-closure")
async def inject_road_closure(
    edge_id: str = "edge_kestrel_pass",
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    edge = db.query(RoadEdge).filter(RoadEdge.id == edge_id).first()
    if edge:
        edge.status = "closed"
        edge.risk_score = 0.95
        alert = Alert(
            severity="CRITICAL",
            type="ROAD_CLOSURE",
            location_id=edge.to_node,
            message=f"CRITICAL DISRUPTION: {edge.name} ({edge.id}) is BLOCKED due to severe blizzard and avalanche risk. High pass isolation imminent for Post Alpha.",
            created_at=datetime.utcnow(),
            is_acknowledged=False
        )
        db.add(alert)
        db.commit()

        await ws_manager.broadcast({
            "type": "ROAD_STATUS_UPDATE",
            "data": {"edge_id": edge.id, "status": "closed", "risk_score": 0.95}
        })
        await ws_manager.broadcast({
            "type": "NEW_ALERT",
            "data": {"severity": "CRITICAL", "message": alert.message}
        })
        return {"status": "success", "message": f"Simulated road closure on {edge.name}. Post Alpha access severed by road."}
    raise HTTPException(status_code=404, detail="Road edge not found")

@router.post("/simulation/inject-fuel-leak")
async def inject_fuel_leak(
    location_id: str = "post_delta",
    drop_pct: float = 65.0,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    stock_entry = (
        db.query(StockLevel)
        .filter(StockLevel.location_id == location_id, StockLevel.class_id == "fuel_pol")
        .order_by(StockLevel.timestamp.desc())
        .first()
    )
    if stock_entry:
        leaked_qty = round(stock_entry.quantity * (1.0 - (drop_pct / 100.0)), 1)
        new_entry = StockLevel(
            location_id=location_id,
            class_id="fuel_pol",
            quantity=leaked_qty,
            timestamp=datetime.utcnow(),
            source="iot"
        )
        db.add(new_entry)
        
        alert = Alert(
            severity="CRITICAL",
            type="ANOMALY_LEAK",
            location_id=location_id,
            message=f"EMERGENCY TELEMETRY ALERT: Sudden {drop_pct:.0f}% drop in Kerosene level at {location_id}. Suspected fuel bladder rupture.",
            created_at=datetime.utcnow(),
            is_acknowledged=False
        )
        db.add(alert)
        db.commit()

        await ws_manager.broadcast({
            "type": "STOCK_UPDATE",
            "data": {"location_id": location_id, "class_id": "fuel_pol", "quantity": leaked_qty}
        })
        await ws_manager.broadcast({
            "type": "NEW_ALERT",
            "data": {"severity": "CRITICAL", "message": alert.message}
        })
        return {"status": "success", "message": f"Injected fuel leak at {location_id}. Stock dropped from {stock_entry.quantity} to {leaked_qty} L."}
    raise HTTPException(status_code=404, detail="Stock entry not found")

@router.post("/simulation/reset")
async def reset_simulation(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    # Reopen road edges
    edges = db.query(RoadEdge).all()
    for e in edges:
        e.status = "open"
        e.risk_score = 0.25 if "pass" in e.id else 0.08
    db.commit()

    await ws_manager.broadcast({"type": "RESET", "message": "Simulation status reset to normal operating baseline."})
    return {"status": "success", "message": "Simulation reset to baseline."}

# ----------------- WEBSOCKET -----------------
@router.websocket("/ws/live")
async def websocket_live_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            # Keep connection open and receive optional ping messages
            data = await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
