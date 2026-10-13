from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user, check_location_access
from app.models.models import User, Location, Alert
from app.schemas.location import LocationOut, LocationStatusOut
from app.schemas.alert import AlertOut
from app.services.dos_engine import dos_engine

router = APIRouter(prefix="/locations", tags=["Locations"])

@router.get("", response_model=List[LocationOut])
def get_locations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role == "field_commander" and current_user.location_id:
        return db.query(Location).filter(Location.id == current_user.location_id).all()
    return db.query(Location).all()

@router.get("/{location_id}", response_model=LocationOut)
def get_location(
    location_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    check_location_access(current_user, location_id)
    loc = db.query(Location).filter(Location.id == location_id).first()
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location {location_id} not found")
    return loc

@router.get("/{location_id}/status", response_model=LocationStatusOut)
def get_location_status(
    location_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    check_location_access(current_user, location_id)
    loc = db.query(Location).filter(Location.id == location_id).first()
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location {location_id} not found")

    all_dos = dos_engine.calculate_dos_for_all(db=db)
    loc_dos = [item for item in all_dos if item["location_id"] == location_id]
    recent_alerts = (
        db.query(Alert)
        .filter(Alert.location_id == location_id)
        .order_by(Alert.created_at.desc())
        .limit(10)
        .all()
    )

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

    return LocationStatusOut(
        location=LocationOut.model_validate(loc),
        worst_severity=worst_severity,
        dos_summary=loc_dos,
        alerts=[AlertOut.model_validate(a).model_dump() for a in recent_alerts]
    )
