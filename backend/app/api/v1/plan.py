from typing import List, Optional, Dict, Any
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user, require_role
from app.models.models import User, MovementPlan, PlanLeg, Location
from app.schemas.plan import (
    MovementPlanOut, PlanLegOut, PlanGenerateRequest, PlanUpdatePatch
)
from app.services.audit import record_audit
from app.optimizer.routing_optimizer import routing_optimizer
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/plan", tags=["Movement Plans"])

@router.post("/generate", response_model=MovementPlanOut)
async def generate_plan(
    req: PlanGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    plan = routing_optimizer.generate_movement_plan(
        db=db,
        target_locations=req.target_locations or [],
        urgency_filter=req.urgency_filter or "all",
        max_solve_time_seconds=req.max_solve_time_seconds or 5.0
    )
    plan.created_by = current_user.username
    db.commit()
    db.refresh(plan)

    # Audit log
    record_audit(
        db=db,
        user=current_user.username,
        action="GENERATE_MOVEMENT_PLAN",
        details={"plan_id": plan.id, "legs_count": len(plan.legs)}
    )

    await ws_manager.broadcast({
        "type": "PLAN_GENERATED",
        "data": {
            "plan_id": plan.id,
            "status": plan.status,
            "total_risk_score": plan.total_risk_score,
            "legs_count": len(plan.legs)
        }
    })

    return plan

@router.get("", response_model=List[MovementPlanOut])
def get_plans(
    status_filter: Optional[str] = None,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(MovementPlan)
    if status_filter:
        query = query.filter(MovementPlan.status == status_filter.lower())
    return query.order_by(MovementPlan.created_at.desc()).offset(offset).limit(limit).all()

@router.get("/{plan_id}")
def get_plan_details(
    plan_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
) -> Dict[str, Any]:
    """
    Returns movement plan details along with GeoJSON LineString coordinates for each leg.
    """
    plan = db.query(MovementPlan).filter(MovementPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail=f"Movement plan {plan_id} not found")

    locations = {loc.id: loc for loc in db.query(Location).all()}

    geojson_legs = []
    for leg in plan.legs:
        from_loc = locations.get(leg.from_location_id)
        to_loc = locations.get(leg.to_location_id)
        coords = []
        if from_loc and to_loc:
            coords = [
                [from_loc.longitude, from_loc.latitude],
                [to_loc.longitude, to_loc.latitude]
            ]
        geojson_legs.append({
            "id": leg.id,
            "from_location_id": leg.from_location_id,
            "from_location_name": from_loc.name if from_loc else leg.from_location_id,
            "to_location_id": leg.to_location_id,
            "to_location_name": to_loc.name if to_loc else leg.to_location_id,
            "class_id": leg.class_id,
            "quantity": leg.quantity,
            "mode": leg.mode,
            "vehicle_id": leg.vehicle_id,
            "depart_time": leg.depart_time.isoformat(),
            "eta": leg.eta.isoformat(),
            "risk_score": leg.risk_score,
            "geometry": {
                "type": "LineString",
                "coordinates": coords
            }
        })

    return {
        "id": plan.id,
        "status": plan.status,
        "created_by": plan.created_by,
        "created_at": plan.created_at.isoformat() if plan.created_at else None,
        "approved_by": plan.approved_by,
        "approved_at": plan.approved_at.isoformat() if plan.approved_at else None,
        "total_risk_score": plan.total_risk_score,
        "total_cost": plan.total_cost,
        "notes": plan.notes,
        "legs": geojson_legs
    }

@router.post("/{plan_id}/approve", response_model=MovementPlanOut)
async def approve_plan(
    plan_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    plan = db.query(MovementPlan).filter(MovementPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail=f"Movement plan {plan_id} not found")

    plan.status = "approved"
    plan.approved_by = current_user.username
    plan.approved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(plan)

    # Audit log
    record_audit(
        db=db,
        user=current_user.username,
        action="APPROVE_MOVEMENT_PLAN",
        details={"plan_id": plan.id}
    )

    await ws_manager.broadcast({
        "type": "PLAN_APPROVED",
        "data": {"plan_id": plan.id, "approved_by": plan.approved_by}
    })

    return plan

@router.post("/{plan_id}/reject", response_model=MovementPlanOut)
async def reject_plan(
    plan_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    plan = db.query(MovementPlan).filter(MovementPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail=f"Movement plan {plan_id} not found")

    plan.status = "rejected"
    db.commit()
    db.refresh(plan)

    # Audit log
    record_audit(
        db=db,
        user=current_user.username,
        action="REJECT_MOVEMENT_PLAN",
        details={"plan_id": plan.id}
    )

    await ws_manager.broadcast({
        "type": "PLAN_REJECTED",
        "data": {"plan_id": plan.id, "rejected_by": current_user.username}
    })

    return plan

@router.patch("/{plan_id}", response_model=MovementPlanOut)
def patch_plan(
    plan_id: str,
    patch: PlanUpdatePatch,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner", "admin"]))
):
    plan = db.query(MovementPlan).filter(MovementPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail=f"Movement plan {plan_id} not found")

    if patch.status is not None:
        plan.status = patch.status
    if patch.notes is not None:
        plan.notes = patch.notes
    db.commit()
    db.refresh(plan)

    record_audit(
        db=db,
        user=current_user.username,
        action="PATCH_MOVEMENT_PLAN",
        details={"plan_id": plan.id, "status": plan.status}
    )

    return plan
