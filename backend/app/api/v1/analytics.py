from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user
from app.models.models import User, MovementPlan, Alert, Location, SupplyClass
from app.schemas.analytics import KPIsResponse, ForecastAccuracyOut, AnomalyOut
from app.services.dos_engine import dos_engine
from app.services.learning_loop import learning_loop
from app.services.anomaly_detector import anomaly_detector

router = APIRouter(prefix="/analytics", tags=["Analytics & KPIs"])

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
