import logging
from typing import List, Optional

import anyio
from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy.orm import Session

from app.core.deps import check_location_access, get_current_user, require_role
from app.core.errors import AppError
from app.db.session import get_db
from app.models.models import SupplyClass, SupplyFacility, SupplyProposal, User
from app.realtime.ws_manager import ws_manager
from app.schemas.supply import (
    BaseInventoryOut, BaseStatusOut, FacilityInventoryOut, FacilityInventoryUpdate, FacilityOut, ProposalCreate,
    ProposalDecision, ProposalOut, RecommendationOut, RecommendationRequest, VerifyOut, VerifyRequest,
)
from app.services import inventory_contract as ic
from app.services import supply_network, supply_proposals

logger = logging.getLogger("predictive_logistics.supply")
router = APIRouter(prefix="/supply", tags=["Supply Network"])


def _broadcast(message: dict) -> None:
    """Best-effort WebSocket notification from a sync (threadpool) endpoint."""
    try:
        anyio.from_thread.run(ws_manager.broadcast, message)
    except Exception as exc:  # no event loop (tests) or no clients
        logger.debug(f"Supply broadcast skipped: {exc}")


def _proposal_event(p: SupplyProposal) -> dict:
    return {"type": "SUPPLY_UPDATE", "data": {
        "proposal_id": p.id, "status": p.status, "location_id": p.base_location_id, "class_id": p.class_id,
    }}


def _facility_out(db: Session, f: SupplyFacility, cfg: dict) -> dict:
    now = supply_network.now_utc()
    classes = {c.id: c for c in db.query(SupplyClass).all()}
    rows = []
    for inv in sorted(f.inventory, key=lambda i: i.class_id):
        sc = classes.get(inv.class_id)
        canonical = sc.unit if sc else inv.unit
        factor = ic.conversion_factor(inv.unit, canonical)
        transferable = (
            ic.round_down(ic.supplier_transferable(inv.on_hand, inv.reserved, inv.protected_minimum) * factor, canonical)
            if factor is not None and not any(ic.quantity_problem(v) for v in (inv.on_hand, inv.reserved, inv.protected_minimum))
            else None
        )
        rows.append(FacilityInventoryOut(
            class_id=inv.class_id,
            class_name=sc.name if sc else inv.class_id,
            unit=canonical,
            recorded_unit=inv.unit,
            conversion_factor=factor,
            on_hand=inv.on_hand,
            reserved=inv.reserved,
            protected_minimum=inv.protected_minimum,
            transferable=transferable,
            last_updated=ic.as_utc(inv.updated_at).isoformat() if inv.updated_at else None,
            freshness="stale" if ic.is_stale(inv.updated_at, now, cfg["inventory_stale_after_hours"]) else "fresh",
            version=inv.version,
        ))
    stamps = [r.last_updated for r in rows if r.last_updated]
    return FacilityOut(
        id=f.id, code=f.code, name=f.name, facility_type=f.facility_type, latitude=f.latitude, longitude=f.longitude,
        status=f.status, is_synthetic=bool(f.is_synthetic), data_source=f.data_source or "unknown", notes=f.notes,
        last_updated=max(stamps) if stamps else None, any_stale=any(r.freshness == "stale" for r in rows),
        inventory=rows,
    ).model_dump()


# ------------------------------------------------------------------ facilities

@router.get("/facilities", response_model=List[FacilityOut])
def list_facilities(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    cfg = supply_network.load_config(db)
    return [_facility_out(db, f, cfg) for f in db.query(SupplyFacility).order_by(SupplyFacility.code).all()]


@router.get("/facilities/{facility_id}", response_model=FacilityOut)
def get_facility(facility_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    f = db.query(SupplyFacility).filter(SupplyFacility.id == facility_id).first()
    if not f:
        raise AppError(f"Facility {facility_id} not found", code="NOT_FOUND", status_code=404)
    return _facility_out(db, f, supply_network.load_config(db))


@router.patch("/facilities/{facility_id}/inventory/{class_id}", response_model=FacilityOut)
def update_facility_inventory(
    facility_id: str,
    class_id: str,
    body: FacilityInventoryUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_role(["planner"])),
):
    supply_proposals.update_facility_inventory(
        db, current_user, facility_id, class_id, body.on_hand, body.reserved, body.protected_minimum, body.mark_counted,
    )
    _broadcast({"type": "SUPPLY_UPDATE", "data": {"facility_id": facility_id, "class_id": class_id}})
    f = db.query(SupplyFacility).filter(SupplyFacility.id == facility_id).first()
    return _facility_out(db, f, supply_network.load_config(db))


# ------------------------------------------------------------------ bases

@router.get("/bases/status", response_model=List[BaseStatusOut])
def get_base_statuses(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    ids = [current_user.location_id] if current_user.role == "field_commander" and current_user.location_id else None
    return supply_network.base_statuses(db, ids)


@router.get("/bases/{location_id}/inventory", response_model=BaseInventoryOut)
def get_base_inventory(location_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    check_location_access(current_user, location_id)
    return supply_network.base_inventory(db, location_id)


# ------------------------------------------------------------------ recommendations

@router.post("/recommendations", response_model=RecommendationOut)
def create_recommendation(body: RecommendationRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    """Calculate a supply recommendation. Read-only: nothing is reserved or moved."""
    check_location_access(current_user, body.base_location_id)
    return supply_network.recommend(db, body.base_location_id, body.class_id, body.preferred_facility_id)


@router.post("/recommendations/verify", response_model=VerifyOut)
def verify_recommendation(body: VerifyRequest, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    check_location_access(current_user, body.base_location_id)
    return supply_network.verify_recommendation(
        db, body.base_location_id, body.class_id, body.inventory_fingerprint, body.fingerprint_components,
    )


# ------------------------------------------------------------------ proposals

@router.get("/proposals", response_model=List[ProposalOut])
def list_proposals(
    base_location_id: Optional[str] = None,
    class_id: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role == "field_commander" and current_user.location_id:
        base_location_id = current_user.location_id
    q = db.query(SupplyProposal)
    if base_location_id:
        q = q.filter(SupplyProposal.base_location_id == base_location_id)
    if class_id:
        q = q.filter(SupplyProposal.class_id == class_id)
    if status:
        q = q.filter(SupplyProposal.status == status)
    return [supply_proposals.serialize(db, p) for p in q.order_by(SupplyProposal.created_at.desc()).limit(limit).all()]


@router.post("/proposals", response_model=ProposalOut, status_code=201)
def create_proposal(
    body: ProposalCreate,
    idempotency_key: Optional[str] = Header(None, alias="Idempotency-Key", max_length=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    check_location_access(current_user, body.base_location_id)
    p = supply_proposals.create_proposal(
        db, current_user, body.base_location_id, body.class_id, body.inventory_fingerprint,
        body.fingerprint_components, body.preferred_facility_id, body.idempotency_key or idempotency_key,
    )
    _broadcast(_proposal_event(p))
    return supply_proposals.serialize(db, p)


@router.get("/proposals/{proposal_id}", response_model=ProposalOut)
def get_proposal(proposal_id: str, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    p = supply_proposals._get(db, proposal_id)
    check_location_access(current_user, p.base_location_id)
    return supply_proposals.serialize(db, p, live_check=True)


@router.post("/proposals/{proposal_id}/approve", response_model=ProposalOut)
def approve_proposal(proposal_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_role(["planner"]))):
    try:
        p = supply_proposals.approve(db, current_user, proposal_id)
    except AppError as exc:
        if exc.code == "STALE_PROPOSAL":
            _broadcast({"type": "SUPPLY_UPDATE", "data": {"proposal_id": proposal_id, "status": "stale"}})
        raise
    _broadcast(_proposal_event(p))
    return supply_proposals.serialize(db, p)


@router.post("/proposals/{proposal_id}/reject", response_model=ProposalOut)
def reject_proposal(proposal_id: str, body: Optional[ProposalDecision] = None, db: Session = Depends(get_db), current_user: User = Depends(require_role(["planner"]))):
    p = supply_proposals.reject(db, current_user, proposal_id, body.note if body else None)
    _broadcast(_proposal_event(p))
    return supply_proposals.serialize(db, p)


@router.post("/proposals/{proposal_id}/cancel", response_model=ProposalOut)
def cancel_proposal(proposal_id: str, body: Optional[ProposalDecision] = None, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    existing = supply_proposals._get(db, proposal_id)
    if current_user.role not in ("planner", "admin") and existing.created_by != current_user.username:
        raise AppError("Only the creator or a planner can cancel this proposal", code="FORBIDDEN", status_code=403)
    p = supply_proposals.cancel(db, current_user, proposal_id, body.note if body else None)
    _broadcast(_proposal_event(p))
    return supply_proposals.serialize(db, p)


@router.post("/proposals/{proposal_id}/receive", response_model=ProposalOut)
def receive_proposal(proposal_id: str, db: Session = Depends(get_db), current_user: User = Depends(require_role(["planner"]))):
    p = supply_proposals.receive(db, current_user, proposal_id)
    _broadcast(_proposal_event(p))
    _broadcast({"type": "STOCK_UPDATE", "data": {"location_id": p.base_location_id, "class_id": p.class_id}})
    return supply_proposals.serialize(db, p)
