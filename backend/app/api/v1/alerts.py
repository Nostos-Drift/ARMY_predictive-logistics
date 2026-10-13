from typing import List, Optional
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user, check_location_access
from app.models.models import User, Alert
from app.schemas.alert import AlertOut, AlertAckRequest, AlertSummaryOut
from app.services.audit import record_audit

router = APIRouter(prefix="/alerts", tags=["Alerts"])

@router.get("", response_model=List[AlertOut])
def get_alerts(
    severity: Optional[str] = None,
    unacknowledged_only: bool = False,
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Alert)
    if current_user.role == "field_commander" and current_user.location_id:
        query = query.filter(Alert.location_id == current_user.location_id)
    if severity:
        query = query.filter(Alert.severity == severity.upper())
    if unacknowledged_only:
        query = query.filter(Alert.is_acknowledged == False)

    return query.order_by(Alert.created_at.desc()).offset(offset).limit(limit).all()

@router.get("/summary", response_model=AlertSummaryOut)
def get_alerts_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Alert)
    if current_user.role == "field_commander" and current_user.location_id:
        query = query.filter(Alert.location_id == current_user.location_id)

    alerts = query.order_by(Alert.created_at.desc()).all()
    critical = sum(1 for a in alerts if a.severity == "CRITICAL" and not a.is_acknowledged)
    warning = sum(1 for a in alerts if a.severity == "WARNING" and not a.is_acknowledged)
    watch = sum(1 for a in alerts if a.severity == "WATCH" and not a.is_acknowledged)
    unack = sum(1 for a in alerts if not a.is_acknowledged)

    return AlertSummaryOut(
        total_active=len([a for a in alerts if not a.is_acknowledged]),
        critical=critical,
        warning=warning,
        watch=watch,
        unacknowledged=unack,
        recent_alerts=[AlertOut.model_validate(a) for a in alerts[:10]]
    )

@router.post("/{alert_id}/ack", response_model=AlertOut)
def acknowledge_alert(
    alert_id: str,
    ack_data: Optional[AlertAckRequest] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail=f"Alert {alert_id} not found")

    check_location_access(current_user, alert.location_id)

    alert.is_acknowledged = True
    alert.acknowledged_by = current_user.username
    db.commit()
    db.refresh(alert)

    # Audit log
    record_audit(
        db=db,
        user=current_user.username,
        action="ACKNOWLEDGE_ALERT",
        details={"alert_id": alert.id, "severity": alert.severity, "type": alert.type}
    )

    return alert
