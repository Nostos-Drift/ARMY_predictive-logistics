from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user
from app.models.models import User
from app.schemas.prepositioning import PrepositioningResponse
from app.services.prepositioning import prepositioning_engine

router = APIRouter(prefix="/prepositioning", tags=["Pre-positioning Engine"])

@router.get("", response_model=PrepositioningResponse)
def get_prepositioning_plan(
    weeks: int = Query(12, alias="weeks", ge=1, le=52, description="Target stocking horizon in weeks"),
    horizon_weeks: int = Query(12, ge=1, le=52, description="Alternative alias for weeks"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    target_weeks = weeks if weeks != 12 else horizon_weeks
    plan = prepositioning_engine.generate_prepositioning_plan(
        db=db,
        horizon_weeks=target_weeks
    )
    return plan
