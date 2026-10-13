from typing import List, Optional
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.deps import get_current_user, check_location_access
from app.models.models import User, StockLevel, ConsumptionHistory, SupplyClass
from app.schemas.stock import StockLevelOut, StockManualCreate, StockHistoryOut, SupplyClassOut
from app.services.audit import record_audit
from app.services.anomaly_detector import anomaly_detector
from app.websocket.manager import ws_manager

router = APIRouter(prefix="/stock", tags=["Stock"])

@router.get("", response_model=List[StockLevelOut])
def get_stock(
    location_id: Optional[str] = None,
    class_id: Optional[str] = None,
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role == "field_commander" and current_user.location_id:
        location_id = current_user.location_id

    query = db.query(StockLevel)
    if location_id:
        query = query.filter(StockLevel.location_id == location_id)
    if class_id:
        query = query.filter(StockLevel.class_id == class_id)
    return query.order_by(StockLevel.timestamp.desc()).offset(offset).limit(limit).all()

@router.get("/history", response_model=List[StockHistoryOut])
def get_stock_history(
    location_id: Optional[str] = None,
    class_id: Optional[str] = None,
    days: int = Query(30, ge=1, le=730),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    if current_user.role == "field_commander" and current_user.location_id:
        location_id = current_user.location_id

    query = db.query(ConsumptionHistory)
    if location_id:
        query = query.filter(ConsumptionHistory.location_id == location_id)
    if class_id:
        query = query.filter(ConsumptionHistory.class_id == class_id)
    return query.order_by(ConsumptionHistory.date.desc()).offset(offset).limit(limit).all()

@router.post("/manual", response_model=StockLevelOut)
async def post_stock_manual(
    stock_in: StockManualCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    check_location_access(current_user, stock_in.location_id)

    entry = StockLevel(
        location_id=stock_in.location_id,
        class_id=stock_in.class_id,
        quantity=stock_in.quantity,
        timestamp=datetime.now(timezone.utc),
        source="manual"
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    # Audit log
    record_audit(
        db=db,
        user=current_user.username,
        action="MANUAL_STOCK_UPDATE",
        details={
            "location_id": stock_in.location_id,
            "class_id": stock_in.class_id,
            "quantity": stock_in.quantity
        }
    )

    # Trigger anomaly check & broadcast
    try:
        anomaly_detector.scan_for_anomalies(db)
    except Exception:
        pass

    await ws_manager.broadcast({
        "type": "STOCK_UPDATE",
        "data": {
            "location_id": entry.location_id,
            "class_id": entry.class_id,
            "quantity": entry.quantity,
            "timestamp": entry.timestamp.isoformat()
        }
    })

    return entry

@router.get("/classes", response_model=List[SupplyClassOut])
def get_supply_classes(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return db.query(SupplyClass).all()
