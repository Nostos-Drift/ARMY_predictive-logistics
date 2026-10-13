from typing import Optional, Dict, Any
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from app.models.models import AuditLog

def record_audit(
    db: Session,
    user: str,
    action: str,
    details: Optional[Dict[str, Any]] = None
) -> AuditLog:
    log_entry = AuditLog(
        user=user,
        action=action,
        timestamp=datetime.now(timezone.utc),
        details_json=details or {}
    )
    db.add(log_entry)
    db.commit()
    db.refresh(log_entry)
    return log_entry
