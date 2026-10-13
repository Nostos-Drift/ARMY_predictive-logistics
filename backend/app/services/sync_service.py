from typing import List, Dict, Any, Optional
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.models.models import SyncLog, StockLevel, Alert, Location, MovementPlan, User
from app.schemas.sync import SyncActionItem, SyncPushResult
from app.services.audit import record_audit

class SyncService:
    def process_push_actions(self, db: Session, client_id: str, items: List[SyncActionItem]) -> List[SyncPushResult]:
        results = []
        for item in items:
            # Check idempotency key
            existing = db.query(SyncLog).filter(SyncLog.idempotency_key == item.idempotency_key).first()
            if existing:
                results.append(SyncPushResult(
                    idempotency_key=item.idempotency_key,
                    status="duplicate",
                    message="Action was previously applied (idempotency key matched)"
                ))
                continue

            try:
                # Apply action
                if item.action == "MANUAL_STOCK":
                    payload = item.payload
                    stock_entry = StockLevel(
                        location_id=payload["location_id"],
                        class_id=payload["class_id"],
                        quantity=payload["quantity"],
                        timestamp=item.client_timestamp,
                        source="offline_sync"
                    )
                    db.add(stock_entry)

                elif item.action == "ACK_ALERT":
                    payload = item.payload
                    alert_id = payload.get("alert_id")
                    if alert_id:
                        alert = db.query(Alert).filter(Alert.id == alert_id).first()
                        if alert:
                            alert.is_acknowledged = True
                            alert.acknowledged_by = f"sync_{client_id}"

                # Record sync log
                sync_log = SyncLog(
                    client_id=client_id,
                    action=item.action,
                    idempotency_key=item.idempotency_key,
                    client_timestamp=item.client_timestamp,
                    server_timestamp=datetime.now(timezone.utc),
                    status="applied",
                    payload_json=item.payload
                )
                db.add(sync_log)
                db.commit()

                results.append(SyncPushResult(
                    idempotency_key=item.idempotency_key,
                    status="applied",
                    message="Successfully synced and applied offline state"
                ))

            except Exception as e:
                db.rollback()
                results.append(SyncPushResult(
                    idempotency_key=item.idempotency_key,
                    status="error",
                    message=f"Failed to apply: {str(e)}"
                ))

        return results

    def pull_sync_data(self, db: Session, user: User, since: Optional[datetime] = None) -> Dict[str, Any]:
        server_now = datetime.now(timezone.utc).isoformat()

        loc_query = db.query(Location)
        if user.role == "field_commander" and user.location_id:
            loc_query = loc_query.filter(Location.id == user.location_id)
        locations = loc_query.all()
        loc_ids = [l.id for l in locations]

        stocks_query = db.query(StockLevel).filter(StockLevel.location_id.in_(loc_ids))
        if since:
            stocks_query = stocks_query.filter(StockLevel.timestamp >= since)
        stocks = stocks_query.order_by(StockLevel.timestamp.desc()).limit(100).all()

        alerts_query = db.query(Alert).filter(Alert.location_id.in_(loc_ids))
        if since:
            alerts_query = alerts_query.filter(Alert.created_at >= since)
        alerts = alerts_query.order_by(Alert.created_at.desc()).limit(50).all()

        plans_query = db.query(MovementPlan)
        if since:
            plans_query = plans_query.filter(MovementPlan.created_at >= since)
        plans = plans_query.order_by(MovementPlan.created_at.desc()).limit(20).all()

        return {
            "server_timestamp": server_now,
            "locations": [{"id": l.id, "name": l.name, "type": l.type, "strength": l.strength} for l in locations],
            "stock_levels": [{"location_id": s.location_id, "class_id": s.class_id, "quantity": s.quantity, "timestamp": s.timestamp.isoformat()} for s in stocks],
            "alerts": [{"id": a.id, "severity": a.severity, "type": a.type, "message": a.message, "is_acknowledged": a.is_acknowledged} for a in alerts],
            "plans": [{"id": p.id, "status": p.status, "total_risk_score": p.total_risk_score} for p in plans]
        }

sync_service = SyncService()
