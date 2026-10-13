from typing import List, Dict, Any
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user
from app.models.models import User, Vehicle
from app.schemas.vehicle import VehicleOut, VehicleTrackOut

router = APIRouter(prefix="/vehicles", tags=["Vehicles"])

@router.get("", response_model=List[VehicleOut])
def get_vehicles(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return db.query(Vehicle).all()

@router.get("/{vehicle_id}/track", response_model=VehicleTrackOut)
def get_vehicle_track(
    vehicle_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    v = db.query(Vehicle).filter(Vehicle.id == vehicle_id).first()
    if not v:
        raise HTTPException(status_code=404, detail=f"Vehicle {vehicle_id} not found")

    # Generate synthetic telemetry trail leading to current location
    lat = v.current_lat or 34.2
    lng = v.current_lng or 77.8
    trail = [
        {"lat": round(lat - 0.003, 5), "lng": round(lng - 0.002, 5), "heading": "NE", "speed_kph": 32.0},
        {"lat": round(lat - 0.0015, 5), "lng": round(lng - 0.001, 5), "heading": "NE", "speed_kph": 28.5},
        {"lat": round(lat, 5), "lng": round(lng, 5), "heading": "NE", "speed_kph": 30.0},
    ]

    return VehicleTrackOut(
        vehicle=VehicleOut.model_validate(v),
        trail=trail
    )
