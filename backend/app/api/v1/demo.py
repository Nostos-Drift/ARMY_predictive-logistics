from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user
from app.models.models import User
from app.schemas.demo import (
    DemoInjectRequest, DemoStatusResponse, DemoResetResponse
)
from app.services.demo_service import demo_service
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/demo", tags=["Demo Mode"])

@router.post("/inject")
async def inject_demo_event(
    req: DemoInjectRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    result = demo_service.inject_event(
        db=db,
        event_type=req.event_type,
        user=current_user.username,
        target_location_id=req.target_location_id or "post_alpha",
        target_edge_id=req.target_edge_id or "edge_kestrel_pass"
    )

    await ws_manager.broadcast({
        "type": "DEMO_EVENT_INJECTED",
        "data": result
    })

    return result

@router.post("/reset", response_model=DemoResetResponse)
async def reset_demo_state(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    duration = demo_service.reset_demo(db=db, user=current_user.username)

    await ws_manager.broadcast({
        "type": "DEMO_RESET",
        "data": {"duration_seconds": duration}
    })

    return DemoResetResponse(
        status="success",
        message="System state restored to baseline seed in under 5 seconds.",
        reset_duration_seconds=duration
    )

@router.get("/status", response_model=DemoStatusResponse)
def get_demo_status(
    current_user: User = Depends(get_current_user)
):
    status_data = demo_service.get_status()
    return DemoStatusResponse(
        demo_active=status_data["demo_active"],
        active_events=status_data["active_events"],
        affected_locations=status_data["affected_locations"],
        system_state=status_data["system_state"]
    )
