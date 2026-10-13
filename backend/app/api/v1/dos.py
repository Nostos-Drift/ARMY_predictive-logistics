from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user, check_location_access
from app.models.models import User
from app.schemas.dos import DoSResponse, DoSItemOut
from app.services.dos_engine import dos_engine

router = APIRouter(prefix="/dos", tags=["Days of Supply"])

@router.get("", response_model=DoSResponse)
def get_dos(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    all_dos = dos_engine.calculate_dos_for_all(db=db)

    # Filter for Field Commander
    if current_user.role == "field_commander" and current_user.location_id:
        all_dos = [d for d in all_dos if d["location_id"] == current_user.location_id]

    critical = sum(1 for d in all_dos if d["severity"] == "CRITICAL")
    warning = sum(1 for d in all_dos if d["severity"] == "WARNING")
    watch = sum(1 for d in all_dos if d["severity"] == "WATCH")
    ok = sum(1 for d in all_dos if d["severity"] == "OK")
    unique_locs = len(set(d["location_id"] for d in all_dos))

    return DoSResponse(
        total_locations=unique_locs,
        critical_count=critical,
        warning_count=warning,
        watch_count=watch,
        ok_count=ok,
        items=all_dos
    )

@router.get("/{location_id}", response_model=list[DoSItemOut])
def get_dos_for_location(
    location_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    check_location_access(current_user, location_id)
    all_dos = dos_engine.calculate_dos_for_all(db=db)
    loc_dos = [d for d in all_dos if d["location_id"] == location_id]
    if not loc_dos:
        raise HTTPException(status_code=404, detail=f"No DoS data for location {location_id}")
    return loc_dos
