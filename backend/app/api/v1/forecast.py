from fastapi import APIRouter, Depends, Query, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user, check_location_access
from app.models.models import User, Location, SupplyClass
from app.schemas.forecast import ForecastOut
from app.ml.forecast_models import forecaster

router = APIRouter(prefix="/forecast", tags=["Forecasting"])

@router.get("", response_model=ForecastOut)
def get_forecast(
    location_id: str = Query(..., description="Target Location ID"),
    class_id: str = Query(..., description="Target Supply Class ID"),
    horizon_days: int = Query(7, ge=1, le=30, description="Forecast horizon in days"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    check_location_access(current_user, location_id)

    loc = db.query(Location).filter(Location.id == location_id).first()
    if not loc:
        raise HTTPException(status_code=404, detail=f"Location {location_id} not found")

    sc = db.query(SupplyClass).filter(SupplyClass.id == class_id).first()
    if not sc:
        raise HTTPException(status_code=404, detail=f"Supply Class {class_id} not found")

    try:
        points = forecaster.forecast_demand(
            db=db,
            location_id=location_id,
            class_id=class_id,
            horizon_days=horizon_days
        )
        confidence = "high"
    except Exception as e:
        # Graceful fallback: Never crash the API
        points = forecaster.fallback_rule_based_forecast(
            db=db,
            location=loc,
            class_id=class_id,
            horizon_days=horizon_days
        )
        confidence = "low"

    return ForecastOut(
        location_id=location_id,
        class_id=class_id,
        horizon_days=horizon_days,
        confidence=confidence,
        forecast_points=points
    )
