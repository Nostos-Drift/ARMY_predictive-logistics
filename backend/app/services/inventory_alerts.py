"""
Inventory notifications derived from the same status rules as the base panel.

* ``INVENTORY_CRITICAL`` (CRITICAL) — an item is critical or out of stock.
* ``INVENTORY_STALE``    (WATCH)    — a base's stock readings are older than the freshness limit.

Each condition has a stable identity (``reason`` starts with ``"<kind>:<location>:<class>"``), so a
scan never creates a second open alert for the same thing, and the system closes the alert
(acknowledged_by = "system") once the condition clears. Scans run with the periodic DoS job.
"""
from __future__ import annotations

from typing import Dict, List, Tuple

from sqlalchemy.orm import Session

from app.models.models import Alert, Location
from app.services.supply_network import base_statuses_detail, now_utc

CRITICAL_TYPE = "INVENTORY_CRITICAL"
STALE_TYPE = "INVENTORY_STALE"


def _key(kind: str, location_id: str, class_id: str = "*") -> str:
    return f"{kind}:{location_id}:{class_id}"


def scan(db: Session) -> Dict[str, int]:
    now = now_utc()
    names = {l.id: l.name for l in db.query(Location).all()}
    wanted: Dict[str, Tuple[str, str, str, str, str]] = {}  # key -> (type, severity, location, message, action)

    for loc_id, items in base_statuses_detail(db, now=now).items():
        for item in items:
            if item["status"] in ("critical", "out_of_stock"):
                label = "out of stock" if item["status"] == "out_of_stock" else "critical"
                wanted[_key("critical", loc_id, item["class_id"])] = (
                    CRITICAL_TYPE, "CRITICAL", loc_id,
                    f"{item['class_name']} {label} at {names.get(loc_id, loc_id)}: "
                    f"{item['dos_days']} days of supply vs {item['required_reserve_days']} days required",
                    "Open the base on the map and use Find Nearby Supply, or raise a movement plan.",
                )
        stale = [i for i in items if i["freshness"] == "stale"]
        if stale:
            wanted[_key("stale", loc_id)] = (
                STALE_TYPE, "WATCH", loc_id,
                f"Stock readings are stale at {names.get(loc_id, loc_id)} ({len(stale)} item(s))",
                "Record a fresh stock count before relying on shortages or recommendations.",
            )

    open_alerts = db.query(Alert).filter(Alert.type.in_([CRITICAL_TYPE, STALE_TYPE]), Alert.is_acknowledged == False).all()  # noqa: E712
    open_keys = {}
    for a in open_alerts:
        key = (a.reason or "").split(" ", 1)[0]
        open_keys[key] = a

    created = closed = 0
    for key, (atype, severity, loc_id, message, action) in wanted.items():
        if key in open_keys:
            continue
        db.add(Alert(
            severity=severity, type=atype, location_id=loc_id, message=message,
            reason=f"{key} Raised automatically from current inventory status.",
            recommended_action=action, created_at=now, is_acknowledged=False,
        ))
        created += 1
    for key, alert in open_keys.items():
        if key not in wanted:
            alert.is_acknowledged = True
            alert.acknowledged_by = "system"
            closed += 1
    db.commit()
    return {"created": created, "closed": closed, "active": len(wanted)}
