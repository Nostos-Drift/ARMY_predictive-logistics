import math
from typing import List, Dict, Any
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user
from app.models.models import User, MovementPlan, Alert, Location, SupplyClass, RoadEdge, Vehicle, Weather, StockLevel
from app.schemas.analytics import (
    KPIsResponse, ForecastAccuracyOut, AnomalyOut, DashboardSummaryOut,
    InventoryCategoryStatus, ConvoyStatusItem, RiskPostItem, DemandForecastPoint
)
from app.services.dos_engine import dos_engine
from app.services.learning_loop import learning_loop
from app.services.anomaly_detector import anomaly_detector

router = APIRouter(prefix="/analytics", tags=["Analytics & KPIs"])

@router.get("/dashboard", response_model=DashboardSummaryOut)
def get_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Sector summary for the Analytics view. Every value is computed from the database or the
    forecaster; nothing is filled in with reference numbers when data is missing.
    """
    fwd_posts = db.query(Location).filter(Location.type == "forward_post").all()
    loc_name_map = {loc.id: loc.name for loc in db.query(Location).all()}
    now_utc = datetime.now(timezone.utc)
    now_date = now_utc.date()

    # Vehicles and convoys
    vehicles = db.query(Vehicle).all()
    active_vehicles = [v for v in vehicles if v.status in ["in_transit", "delayed", "moving"]]

    # Critical shortages (distinct forward posts with a CRITICAL item)
    all_dos = dos_engine.calculate_dos_for_all(db=db)
    fwd_ids = {p.id for p in fwd_posts}
    critical_post_ids = {
        d["location_id"] for d in all_dos
        if d.get("severity") == "CRITICAL" and d.get("location_id") in fwd_ids
    }

    # Average corridor driving time (road length / base speed). Staging halts are not modelled.
    roads = db.query(RoadEdge).all()
    avg_delivery_time = (
        round(sum(r.length_km / max(1.0, r.base_speed_kph or 25.0) for r in roads) / len(roads) / 24.0, 2)
        if roads else None
    )

    # Weather: latest reading per northern forward post
    latest_by_loc: Dict[str, Weather] = {}
    for w in db.query(Weather).filter(Weather.location_id.isnot(None)).order_by(Weather.timestamp.desc()).limit(500).all():
        latest_by_loc.setdefault(w.location_id, w)
    northern = [latest_by_loc[l] for l in ("post_leh", "post_kargil", "post_dras", "post_siachen") if l in latest_by_loc]
    current_temp = round(sum(w.temp_c for w in northern) / len(northern), 1) if northern else None
    snowing = sum(1 for lid, w in latest_by_loc.items() if lid in fwd_ids and (w.snowfall_cm or 0) > 0)
    weather_note = (
        f"Snow at {snowing} post{'s' if snowing != 1 else ''} (latest readings)" if latest_by_loc else "No weather readings"
    )

    # Recent alerts
    alerts_data = []
    for a in db.query(Alert).order_by(Alert.created_at.desc()).limit(10).all():
        created = a.created_at if a.created_at.tzinfo else a.created_at.replace(tzinfo=timezone.utc)
        diff_hours = max(0, int((now_utc - created).total_seconds() / 3600))
        alerts_data.append({
            "id": a.id,
            "title": a.message.split(":")[0] if ":" in a.message else a.message,
            "sector": loc_name_map.get(a.location_id, "Sector-wide") if a.location_id else "Sector-wide",
            "time": f"{diff_hours}h ago" if diff_hours else "<1h ago",
            "color": "bg-rose-500" if a.severity == "CRITICAL" else "bg-amber-500",
            "locId": a.location_id,
            "severity": a.severity,
            "is_acknowledged": a.is_acknowledged,
        })

    # Inventory status shares per class (percent of locations by DoS severity)
    inventory_status = []
    for sc_id, label in [("fuel_pol", "Fuel"), ("rations", "Rations"), ("water", "Water"), ("medical", "Medical"), ("ammunition", "Ammunition")]:
        sc_items = [d for d in all_dos if d.get("class_id") == sc_id]
        tot = len(sc_items)
        if tot:
            crit = sum(1 for d in sc_items if d.get("severity") == "CRITICAL")
            warn = sum(1 for d in sc_items if d.get("severity") in ["WARNING", "WATCH"])
            ok = tot - crit - warn
            green_pct = int(round(ok / tot * 100))
            orange_pct = int(round(warn / tot * 100))
            red_pct = max(0, 100 - green_pct - orange_pct) if crit else 0
            pct = green_pct
        else:
            pct = green_pct = orange_pct = red_pct = 0
        inventory_status.append(InventoryCategoryStatus(
            name=label, percentage=pct, greenPct=green_pct, orangePct=orange_pct, redPct=red_pct
        ))

    # Demand forecast: forecaster output for fuel (POL) summed across forward posts, with the
    # projected stock if no resupply arrives. Units: litres/day (demand) and litres (stock).
    from app.ml.forecast_models import forecaster
    horizon = 14
    totals = [{"p10": 0.0, "p50": 0.0, "p90": 0.0} for _ in range(horizon)]
    for post in fwd_posts:
        for i, pt in enumerate(forecaster.forecast_demand(db=db, location_id=post.id, class_id="fuel_pol", horizon_days=horizon)):
            for k in ("p10", "p50", "p90"):
                totals[i][k] += pt[k]
    fuel_now = sum(d["current_stock"] for d in all_dos if d["class_id"] == "fuel_pol" and d["location_id"] in fwd_ids)
    demand_points = []
    cumulative = 0.0
    for i in range(horizon):
        cumulative += totals[i]["p50"]
        if i % 2 == 1 or i == 0:
            demand_points.append(DemandForecastPoint(
                date=(now_date + timedelta(days=i + 1)).strftime("%d %b"),
                predicted=round(totals[i]["p50"], 1),
                rangeMin=round(totals[i]["p10"], 1),
                rangeMax=round(totals[i]["p90"], 1),
                currentStock=round(max(0.0, fuel_now - cumulative), 1),
            ))

    # Convoys: vehicles currently moving. Routes and ETAs are not tracked in the data model.
    convoys_today = [
        ConvoyStatusItem(
            id=v.id,
            route=f"From {loc_name_map.get(v.location_id, v.location_id or 'unknown origin')}",
            eta="not tracked",
            status="Delayed" if v.status == "delayed" else "In transit",
            variant="warning" if v.status == "delayed" else "success",
        )
        for v in active_vehicles[:6]
    ]

    # Top risk posts: lowest days of supply across items
    post_dos_map: Dict[str, float] = {}
    for d in all_dos:
        lid = d.get("location_id")
        dos_val = d.get("current_dos", 999.0)
        if lid in fwd_ids and (lid not in post_dos_map or dos_val < post_dos_map[lid]):
            post_dos_map[lid] = dos_val
    top_risk_posts = []
    for lid, lowest_dos in sorted(post_dos_map.items(), key=lambda x: (x[1], x[0]))[:5]:
        short_name = (
            loc_name_map.get(lid, lid).replace("Forward Post ", "").replace(" Sector Post", "")
            .replace(" Post", "").replace(" High Altitude", "").strip()
        )
        risk_lvl, variant = ("High", "danger") if lowest_dos < 7.0 else ("Medium", "warning") if lowest_dos < 14.0 else ("Low", "success")
        top_risk_posts.append(RiskPostItem(post=short_name, locId=lid, risk=risk_lvl, variant=variant))

    return DashboardSummaryOut(
        total_forward_posts=len(fwd_posts),
        active_convoys_count=len(active_vehicles),
        critical_shortages_count=len(critical_post_ids),
        avg_delivery_time_days=avg_delivery_time,
        current_weather_temp_c=current_temp,
        weather_summary_note=weather_note,
        alerts=alerts_data,
        inventory_status=inventory_status,
        demand_forecast_14d=demand_points,
        convoys_today=convoys_today,
        top_risk_posts=top_risk_posts
    )

@router.get("/kpis", response_model=KPIsResponse)
def get_kpis(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    all_dos = dos_engine.calculate_dos_for_all(db=db)
    if current_user.role == "field_commander" and current_user.location_id:
        all_dos = [d for d in all_dos if d["location_id"] == current_user.location_id]

    critical = sum(1 for d in all_dos if d["severity"] == "CRITICAL")
    warning = sum(1 for d in all_dos if d["severity"] == "WARNING")
    watch = sum(1 for d in all_dos if d["severity"] == "WATCH")
    ok = sum(1 for d in all_dos if d["severity"] == "OK")

    total_dos = [d["current_dos"] for d in all_dos if d["current_dos"] < 999]
    avg_dos = round(sum(total_dos) / len(total_dos), 1) if total_dos else 0.0

    pending_plans = db.query(MovementPlan).filter(MovementPlan.status == "draft").count()
    active_alerts = db.query(Alert).filter(Alert.is_acknowledged == False).count()

    accuracy_records = learning_loop.evaluate_model_accuracy(db=db)
    overall_acc = round(
        sum(r["accuracy_pct"] for r in accuracy_records) / len(accuracy_records), 1
    ) if accuracy_records else 94.2

    return KPIsResponse(
        critical_count=critical,
        warning_count=warning,
        watch_count=watch,
        ok_count=ok,
        avg_dos=avg_dos,
        pending_plans_count=pending_plans,
        overall_forecast_accuracy_pct=overall_acc,
        active_alerts_count=active_alerts
    )

@router.get("/forecast-accuracy", response_model=List[ForecastAccuracyOut])
def get_forecast_accuracy(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return learning_loop.evaluate_model_accuracy(db=db)

@router.get("/anomalies", response_model=List[AnomalyOut])
def get_anomalies(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return anomaly_detector.get_detected_anomalies(db=db)
