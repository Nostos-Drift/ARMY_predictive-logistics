"""
Supply proposal lifecycle (decision support → explicit approval).

    pending_approval ──approve──▶ approved ──receive──▶ received
          │  │                       │
          │  └─reject──▶ rejected    └─cancel──▶ cancelled (reservation released)
          ├─cancel──▶ cancelled
          └─(revalidation fails)──▶ stale

* Creating a proposal never changes stock.
* Approval re-runs the recommendation; if anything relevant changed the
  proposal becomes ``stale``. Otherwise, in one transaction, the status moves
  ``pending_approval → approved`` with a conditional UPDATE (so a second
  approval of the same proposal cannot succeed) and each canteen line is
  reserved with a conditional UPDATE that requires an unchanged inventory
  version and enough transferable stock (so two proposals can never reserve
  the same units).
* Receipt is an explicit, labelled demo action: it deducts the reserved
  quantity from the canteen and appends a stock reading at the base.
"""
from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from sqlalchemy import update
from sqlalchemy.orm import Session

from app.core.errors import AppError
from app.models.models import (
    Alert, FacilityInventory, Location, StockLevel, SupplyClass, SupplyFacility, SupplyProposal,
    SupplyProposalLine, User,
)
from app.services import inventory_contract as ic
from app.services.audit import record_audit
from app.services.supply_network import diff_components, facility_names, fmt_qty, now_utc, recommend

TRANSITIONS = {
    "approve": {"pending_approval"},
    "reject": {"pending_approval"},
    "cancel": {"pending_approval", "approved"},
    "receive": {"approved"},
}
EPS = 1e-9


def _get(db: Session, proposal_id: str) -> SupplyProposal:
    p = db.query(SupplyProposal).filter(SupplyProposal.id == proposal_id).first()
    if not p:
        raise AppError(f"Proposal {proposal_id} not found", code="NOT_FOUND", status_code=404)
    return p


def _alert_ref(proposal_id: str) -> str:
    return f"Proposal {proposal_id}"


def _raise_alert(db: Session, proposal: SupplyProposal, alert_type: str, severity: str, message: str, detail: str, action: str) -> None:
    ref = _alert_ref(proposal.id)
    exists = db.query(Alert).filter(Alert.type == alert_type, Alert.reason.like(f"{ref}%")).first()
    if exists:
        return
    db.add(Alert(
        severity=severity,
        type=alert_type,
        location_id=proposal.base_location_id,
        message=message,
        reason=f"{ref}: {detail}",
        recommended_action=action,
        created_at=now_utc(),
        is_acknowledged=False,
    ))


def _close_alerts(db: Session, proposal: SupplyProposal, alert_types: List[str]) -> None:
    """The system closes notifications whose subject (the pending proposal) has been decided."""
    db.query(Alert).filter(
        Alert.type.in_(alert_types),
        Alert.reason.like(f"{_alert_ref(proposal.id)}%"),
        Alert.is_acknowledged == False,  # noqa: E712
    ).update({Alert.is_acknowledged: True, Alert.acknowledged_by: "system"}, synchronize_session=False)


def serialize(db: Session, p: SupplyProposal, live_check: bool = False) -> Dict[str, Any]:
    base = db.query(Location).filter(Location.id == p.base_location_id).first()
    sc = db.query(SupplyClass).filter(SupplyClass.id == p.class_id).first()
    names = {f.id: f for f in db.query(SupplyFacility).filter(SupplyFacility.id.in_([l.facility_id for l in p.lines])).all()}
    out = {
        "id": p.id,
        "base_location_id": p.base_location_id,
        "base_name": base.name if base else p.base_location_id,
        "class_id": p.class_id,
        "class_name": sc.name if sc else p.class_id,
        "status": p.status,
        "strategy": p.strategy,
        "strategy_description": ic.STRATEGY_DESCRIPTIONS.get(p.strategy),
        "outcome": p.outcome,
        "unit": p.unit,
        "shortage": p.shortage,
        "total_quantity": p.total_quantity,
        "remaining_shortage": p.remaining_shortage,
        "preferred_facility_id": p.preferred_facility_id,
        "explanation": p.explanation,
        "inventory_fingerprint": p.inventory_fingerprint,
        "created_by": p.created_by,
        "created_at": ic.as_utc(p.created_at).isoformat() if p.created_at else None,
        "decided_by": p.decided_by,
        "decided_at": ic.as_utc(p.decided_at).isoformat() if p.decided_at else None,
        "received_at": ic.as_utc(p.received_at).isoformat() if p.received_at else None,
        "status_reason": p.status_reason,
        "is_demo_workflow": True,
        "lines": [
            {
                "sequence": l.sequence,
                "facility_id": l.facility_id,
                "facility_name": names[l.facility_id].name if l.facility_id in names else l.facility_id,
                "facility_code": names[l.facility_id].code if l.facility_id in names else None,
                "latitude": names[l.facility_id].latitude if l.facility_id in names else None,
                "longitude": names[l.facility_id].longitude if l.facility_id in names else None,
                "quantity": l.quantity,
                "unit": p.unit,
                "facility_quantity": l.facility_quantity,
                "facility_unit": l.facility_unit,
                "distance_km": l.distance_km,
                "distance_type": l.distance_type,
                "rationale": l.rationale,
            }
            for l in sorted(p.lines, key=lambda l: l.sequence)
        ],
        "live_check": None,
    }
    if live_check and p.status == "pending_approval":
        out["live_check"] = _live_check(db, p)
    return out


def _live_check(db: Session, p: SupplyProposal) -> Dict[str, Any]:
    try:
        current = recommend(db, p.base_location_id, p.class_id, p.preferred_facility_id)
    except AppError as exc:
        return {"is_current": False, "reasons": [exc.message], "checked_at": now_utc().isoformat()}
    current_ok = current["inventory_fingerprint"] == p.inventory_fingerprint
    reasons = [] if current_ok else diff_components(p.fingerprint_components, current["fingerprint_components"], facility_names(db))
    return {"is_current": current_ok, "reasons": reasons, "checked_at": now_utc().isoformat()}


def create_proposal(
    db: Session,
    user: User,
    base_location_id: str,
    class_id: str,
    inventory_fingerprint: str,
    fingerprint_components: Optional[Dict[str, str]] = None,
    preferred_facility_id: Optional[str] = None,
    idempotency_key: Optional[str] = None,
) -> SupplyProposal:
    if idempotency_key:
        existing = db.query(SupplyProposal).filter(SupplyProposal.idempotency_key == idempotency_key).first()
        if existing:
            if existing.base_location_id != base_location_id or existing.class_id != class_id:
                raise AppError("Idempotency key was already used for a different proposal", code="CONFLICT", status_code=409)
            return existing

    rec = recommend(db, base_location_id, class_id, preferred_facility_id)
    if rec["inventory_fingerprint"] != inventory_fingerprint:
        reasons = diff_components(fingerprint_components, rec["fingerprint_components"], facility_names(db))
        raise AppError(
            "The recommendation is out of date. Recalculate before submitting it for approval.",
            code="STALE_RECOMMENDATION",
            status_code=409,
            extra={"reasons": reasons},
        )
    if rec["outcome"] not in ("full", "partial"):
        raise AppError("There is nothing to propose for this item (no shortage or no eligible supplier).", code="NOTHING_TO_PROPOSE", status_code=422)
    if rec["existing_pending_proposal_id"]:
        raise AppError(
            "A proposal for this base and item is already awaiting approval.",
            code="PROPOSAL_ALREADY_PENDING",
            status_code=409,
            extra={"proposal_id": rec["existing_pending_proposal_id"]},
        )
    if rec["stale_pending_proposal_id"]:
        # The pending proposal was calculated on inventory that has since changed: it can no longer be
        # approved, so it is marked stale and superseded by this recalculated one.
        existing = _get(db, rec["stale_pending_proposal_id"])
        reasons = diff_components(existing.fingerprint_components, rec["fingerprint_components"], facility_names(db))
        _mark_stale(db, existing, ["Superseded by a recalculated proposal"] + reasons, user)

    unit = rec["item"]["unit"]
    p = SupplyProposal(
        base_location_id=base_location_id,
        class_id=class_id,
        status="pending_approval",
        strategy=rec["strategy"],
        outcome=rec["outcome"],
        unit=unit,
        shortage=rec["calculation"]["shortage"],
        total_quantity=rec["total_proposed"],
        remaining_shortage=rec["remaining_shortage"],
        preferred_facility_id=rec["preferred_facility_id"],
        inventory_fingerprint=rec["inventory_fingerprint"],
        fingerprint_components=rec["fingerprint_components"],
        explanation=" ".join(rec["explanation"]),
        idempotency_key=idempotency_key,
        created_by=user.username,
        created_at=now_utc(),
    )
    for line in rec["recommended"]:
        p.lines.append(SupplyProposalLine(
            facility_id=line["facility_id"],
            facility_inventory_id=line["facility_inventory_id"],
            facility_inventory_version=line["facility_inventory_version"],
            sequence=line["sequence"],
            quantity=line["quantity"],
            facility_quantity=line["facility_quantity"],
            facility_unit=line["facility_unit"],
            distance_km=line["distance_km"],
            distance_type=line["distance_type"],
            rationale=line["rationale"],
        ))
    db.add(p)
    db.flush()

    base_name = rec["base"]["name"]
    item_name = rec["item"]["class_name"]
    _raise_alert(
        db, p, "SUPPLY_PROPOSAL", "WATCH",
        message=f"Supply proposal awaiting approval: {fmt_qty(p.total_quantity, unit)} {item_name} to {base_name}",
        detail=f"{len(p.lines)} canteen{'s' if len(p.lines) != 1 else ''}, strategy {p.strategy}.",
        action="Review the proposal on the map and approve or reject it.",
    )
    if p.outcome == "partial":
        _raise_alert(
            db, p, "SUPPLY_INSUFFICIENT", "WARNING",
            message=f"Insufficient nearby stock: {fmt_qty(p.remaining_shortage, unit)} {item_name} unresolved at {base_name}",
            detail=f"Eligible canteens can release {fmt_qty(p.total_quantity, unit)} of the {fmt_qty(p.shortage, unit)} shortage.",
            action="Source the remainder from a depot movement plan or widen the search radius.",
        )
    record_audit(db, user.username, "SUPPLY_PROPOSAL_CREATED", {
        "proposal_id": p.id, "base_location_id": base_location_id, "class_id": class_id,
        "total_quantity": p.total_quantity, "lines": [(l.facility_id, l.quantity) for l in p.lines],
    })
    db.commit()
    db.refresh(p)
    return p


def _require(p: SupplyProposal, action: str) -> None:
    if p.status not in TRANSITIONS[action]:
        raise AppError(
            f"Cannot {action} a proposal that is {p.status.replace('_', ' ')}.",
            code="INVALID_TRANSITION",
            status_code=409,
            extra={"status": p.status},
        )


def _transition(db: Session, p: SupplyProposal, from_status: str, to_status: str, **values: Any) -> None:
    res = db.execute(
        update(SupplyProposal)
        .where(SupplyProposal.id == p.id, SupplyProposal.status == from_status)
        .values(status=to_status, **values)
        .execution_options(synchronize_session=False)
    )
    if res.rowcount != 1:
        db.rollback()
        raise AppError("The proposal was changed by another request. Reload and try again.", code="CONFLICT", status_code=409)


def _mark_stale(db: Session, p: SupplyProposal, reasons: List[str], user: User) -> None:
    """Move pending → stale. If another request already decided the proposal, report that instead."""
    reason = "; ".join(reasons) or "Inventory changed since the proposal was created"
    res = db.execute(
        update(SupplyProposal)
        .where(SupplyProposal.id == p.id, SupplyProposal.status == "pending_approval")
        .values(status="stale", status_reason=reason, decided_at=now_utc())
        .execution_options(synchronize_session=False)
    )
    if res.rowcount != 1:
        db.rollback()
        raise AppError("The proposal was already decided by another request.", code="CONFLICT", status_code=409)
    _close_alerts(db, p, ["SUPPLY_PROPOSAL"])
    base = db.query(Location).filter(Location.id == p.base_location_id).first()
    _raise_alert(
        db, p, "SUPPLY_STALE", "WARNING",
        message=f"Supply proposal invalidated for {base.name if base else p.base_location_id}: inventory changed",
        detail=reason,
        action="Open the base on the map and recalculate nearby supply.",
    )
    record_audit(db, user.username, "SUPPLY_PROPOSAL_STALE", {"proposal_id": p.id, "reasons": reasons})
    db.commit()


def approve(db: Session, user: User, proposal_id: str) -> SupplyProposal:
    p = _get(db, proposal_id)
    _require(p, "approve")

    try:
        current = recommend(db, p.base_location_id, p.class_id, p.preferred_facility_id)
        reasons = (
            [] if current["inventory_fingerprint"] == p.inventory_fingerprint
            else diff_components(p.fingerprint_components, current["fingerprint_components"], facility_names(db))
        )
    except AppError as exc:
        reasons = [exc.message]
    if reasons:
        _mark_stale(db, p, reasons, user)
        raise AppError(
            "The proposal is stale: inventory changed since it was created. Recalculate to get a valid proposal.",
            code="STALE_PROPOSAL", status_code=409, extra={"reasons": reasons},
        )

    now = now_utc()
    lines = sorted(p.lines, key=lambda l: l.sequence)
    _transition(db, p, "pending_approval", "approved", decided_by=user.username, decided_at=now)
    for line in lines:
        res = db.execute(
            update(FacilityInventory)
            .where(
                FacilityInventory.id == line.facility_inventory_id,
                FacilityInventory.version == line.facility_inventory_version,
                FacilityInventory.on_hand - FacilityInventory.reserved - FacilityInventory.protected_minimum
                >= line.facility_quantity - EPS,
            )
            .values(
                reserved=FacilityInventory.reserved + line.facility_quantity,
                version=FacilityInventory.version + 1,
            )
            .execution_options(synchronize_session=False)
        )
        if res.rowcount != 1:
            db.rollback()
            p = _get(db, proposal_id)
            reasons = [f"{line.facility_id} stock changed while the approval was being processed"]
            _mark_stale(db, p, reasons, user)
            raise AppError(
                "The proposal is stale: a canteen's stock changed during approval. Recalculate.",
                code="STALE_PROPOSAL", status_code=409, extra={"reasons": reasons},
            )

    _close_alerts(db, p, ["SUPPLY_PROPOSAL"])
    record_audit(db, user.username, "SUPPLY_PROPOSAL_APPROVED", {
        "proposal_id": p.id, "reserved": [(l.facility_id, l.facility_quantity, l.facility_unit) for l in lines],
    })
    db.commit()
    db.expire_all()
    return _get(db, proposal_id)


def reject(db: Session, user: User, proposal_id: str, note: Optional[str] = None) -> SupplyProposal:
    p = _get(db, proposal_id)
    _require(p, "reject")
    _transition(db, p, "pending_approval", "rejected", decided_by=user.username, decided_at=now_utc(), status_reason=note)
    _close_alerts(db, p, ["SUPPLY_PROPOSAL"])
    record_audit(db, user.username, "SUPPLY_PROPOSAL_REJECTED", {"proposal_id": p.id, "note": note})
    db.commit()
    db.expire_all()
    return _get(db, proposal_id)


def cancel(db: Session, user: User, proposal_id: str, note: Optional[str] = None) -> SupplyProposal:
    p = _get(db, proposal_id)
    _require(p, "cancel")
    was = p.status
    _transition(db, p, was, "cancelled", decided_by=user.username, decided_at=now_utc(), status_reason=note)
    if was == "approved":
        for line in p.lines:
            db.execute(
                update(FacilityInventory)
                .where(FacilityInventory.id == line.facility_inventory_id)
                .values(
                    reserved=FacilityInventory.reserved - line.facility_quantity,
                    version=FacilityInventory.version + 1,
                )
                .execution_options(synchronize_session=False)
            )
            # never leave a negative reservation behind (e.g. after a manual edit)
            db.execute(
                update(FacilityInventory)
                .where(FacilityInventory.id == line.facility_inventory_id, FacilityInventory.reserved < 0)
                .values(reserved=0.0)
                .execution_options(synchronize_session=False)
            )
    _close_alerts(db, p, ["SUPPLY_PROPOSAL", "SUPPLY_INSUFFICIENT"])
    record_audit(db, user.username, "SUPPLY_PROPOSAL_CANCELLED", {"proposal_id": p.id, "previous_status": was})
    db.commit()
    db.expire_all()
    return _get(db, proposal_id)


def receive(db: Session, user: User, proposal_id: str) -> SupplyProposal:
    """Demo receipt: deduct reserved stock at the canteens and add it to the base."""
    p = _get(db, proposal_id)
    _require(p, "receive")
    now = now_utc()
    _transition(db, p, "approved", "received", received_at=now)
    for line in p.lines:
        res = db.execute(
            update(FacilityInventory)
            .where(
                FacilityInventory.id == line.facility_inventory_id,
                FacilityInventory.on_hand >= line.facility_quantity - EPS,
                FacilityInventory.reserved >= line.facility_quantity - EPS,
            )
            .values(
                on_hand=FacilityInventory.on_hand - line.facility_quantity,
                reserved=FacilityInventory.reserved - line.facility_quantity,
                version=FacilityInventory.version + 1,
                updated_at=now,
            )
            .execution_options(synchronize_session=False)
        )
        if res.rowcount != 1:
            db.rollback()
            raise AppError(
                f"Receipt failed: {line.facility_id} no longer holds the reserved quantity.",
                code="CONFLICT", status_code=409,
            )
    latest = (
        db.query(StockLevel)
        .filter(StockLevel.location_id == p.base_location_id, StockLevel.class_id == p.class_id)
        .order_by(StockLevel.timestamp.desc())
        .first()
    )
    db.add(StockLevel(
        location_id=p.base_location_id,
        class_id=p.class_id,
        quantity=round((latest.quantity if latest else 0.0) + p.total_quantity, 3),
        timestamp=now,
        source="supply_transfer",
    ))
    _close_alerts(db, p, ["SUPPLY_INSUFFICIENT"])
    record_audit(db, user.username, "SUPPLY_PROPOSAL_RECEIVED", {"proposal_id": p.id, "total_quantity": p.total_quantity})
    db.commit()
    db.expire_all()
    return _get(db, proposal_id)


def update_facility_inventory(
    db: Session,
    user: User,
    facility_id: str,
    class_id: str,
    on_hand: Optional[float],
    reserved: Optional[float],
    protected_minimum: Optional[float],
    mark_counted: bool,
) -> FacilityInventory:
    inv = db.query(FacilityInventory).filter(
        FacilityInventory.facility_id == facility_id, FacilityInventory.class_id == class_id
    ).first()
    if not inv:
        raise AppError(f"{facility_id} has no {class_id} inventory record", code="NOT_FOUND", status_code=404)
    new_on_hand = inv.on_hand if on_hand is None else on_hand
    new_reserved = inv.reserved if reserved is None else reserved
    new_protected = inv.protected_minimum if protected_minimum is None else protected_minimum
    for name, val in (("on_hand", new_on_hand), ("reserved", new_reserved), ("protected_minimum", new_protected)):
        problem = ic.quantity_problem(val)
        if problem:
            raise AppError(f"{name} is {problem}", code="VALIDATION_ERROR", status_code=422)
    if new_reserved > new_on_hand + EPS:
        raise AppError("Reserved quantity cannot exceed on-hand quantity", code="VALIDATION_ERROR", status_code=422)
    before = (inv.on_hand, inv.reserved, inv.protected_minimum)
    inv.on_hand, inv.reserved, inv.protected_minimum = new_on_hand, new_reserved, new_protected
    inv.version = inv.version + 1
    if mark_counted or on_hand is not None:
        inv.updated_at = now_utc()
    record_audit(db, user.username, "FACILITY_INVENTORY_UPDATE", {
        "facility_id": facility_id, "class_id": class_id, "before": before,
        "after": (new_on_hand, new_reserved, new_protected), "unit": inv.unit,
    })
    db.commit()
    db.refresh(inv)
    return inv
