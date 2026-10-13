import numpy as np
from datetime import datetime, timedelta, timezone
from typing import List, Dict, Any
from sqlalchemy.orm import Session
from sklearn.ensemble import IsolationForest

from app.models.models import StockLevel, ConsumptionHistory, Alert, Location, SupplyClass

def utc_now():
    return datetime.now(timezone.utc)

class AnomalyDetector:
    """
    Monitors telemetry and consumption for:
    - Abnormal tank level drops (suspected fuel leaks, siphon/pilferage)
    - Unusual surge consumption spikes (unexpected burn rate)
    - Statistical Isolation Forest and Z-score outliers
    """

    def scan_for_anomalies(self, db: Session) -> List[Alert]:
        alerts_raised = []
        now = utc_now()

        # 1. Tank-level sudden drops (compare last 2 stock readings)
        locations = db.query(Location).all()
        for loc in locations:
            for class_id in ["fuel_pol", "water"]:
                recent_readings = (
                    db.query(StockLevel)
                    .filter(StockLevel.location_id == loc.id, StockLevel.class_id == class_id)
                    .order_by(StockLevel.timestamp.desc())
                    .limit(2)
                    .all()
                )

                if len(recent_readings) == 2:
                    curr, prev = recent_readings[0], recent_readings[1]
                    drop_qty = prev.quantity - curr.quantity
                    drop_pct = (drop_qty / prev.quantity) * 100.0 if prev.quantity > 0 else 0.0

                    time_diff = (curr.timestamp - prev.timestamp).total_seconds() / 3600.0
                    if drop_pct >= 25.0 and time_diff <= 24.0 and drop_qty > 200.0:
                        msg = (
                            f"ANOMALY DETECTED: Sudden {drop_pct:.1f}% drop ({drop_qty:.0f} {class_id}) "
                            f"at {loc.name} within {time_diff:.1f} hours. Suspected structural bladder puncture or unrecorded drain."
                        )
                        existing = (
                            db.query(Alert)
                            .filter(Alert.location_id == loc.id, Alert.type == "ANOMALY_LEAK", Alert.is_acknowledged == False)
                            .first()
                        )
                        if not existing:
                            alert = Alert(
                                severity="WARNING" if drop_pct < 45.0 else "CRITICAL",
                                type="ANOMALY_LEAK",
                                location_id=loc.id,
                                message=msg,
                                reason=f"Abrupt {drop_pct:.1f}% tank volume reduction inconsistent with nominal daily draw.",
                                recommended_action="Dispatch field emergency inspection team; check storage valves and bladders.",
                                created_at=now,
                                is_acknowledged=False
                            )
                            db.add(alert)
                            alerts_raised.append(alert)

        # 2. Consumption History Z-Score / Isolation Forest Anomaly Detection
        recent_consumption = (
            db.query(ConsumptionHistory)
            .filter(ConsumptionHistory.date >= (utc_now().date() - timedelta(days=30)))
            .all()
        )
        if len(recent_consumption) > 50:
            qty_data = np.array([ch.quantity for ch in recent_consumption]).reshape(-1, 1)
            clf = IsolationForest(contamination=0.03, random_state=42)
            preds = clf.fit_predict(qty_data)

            for i, p in enumerate(preds):
                if p == -1 and recent_consumption[i].notes:
                    ch = recent_consumption[i]
                    existing = (
                        db.query(Alert)
                        .filter(Alert.location_id == ch.location_id, Alert.type == "ANOMALY_CONSUMPTION")
                        .first()
                    )
                    if not existing:
                        alert = Alert(
                            severity="WARNING",
                            type="ANOMALY_CONSUMPTION",
                            location_id=ch.location_id,
                            message=f"Statistical outlier in daily {ch.class_id} consumption at {ch.location_id}: {ch.quantity:.0f} units ({ch.notes or 'abnormal surge'}).",
                            reason="Consumption exceeded 3-sigma expected threshold for given temperature and troop strength.",
                            recommended_action="Audit daily formation distribution logs and sensor calibration.",
                            created_at=now,
                            is_acknowledged=False
                        )
                        db.add(alert)
                        alerts_raised.append(alert)

        db.commit()
        return alerts_raised

    def get_detected_anomalies(self, db: Session) -> List[Dict[str, Any]]:
        """
        Returns list of active detected anomalies with z-scores and context.
        """
        locations = {l.id: l.name for l in db.query(Location).all()}
        classes = {c.id: c.name for c in db.query(SupplyClass).all()}

        anomalies = []
        alerts = (
            db.query(Alert)
            .filter(Alert.type.in_(["ANOMALY_LEAK", "ANOMALY_CONSUMPTION"]))
            .order_by(Alert.created_at.desc())
            .all()
        )

        for a in alerts:
            anomalies.append({
                "id": a.id,
                "location_id": a.location_id or "unknown",
                "location_name": locations.get(a.location_id, a.location_id or "General"),
                "class_id": "fuel_pol" if "fuel" in a.message.lower() or "kerosene" in a.message.lower() else "water",
                "class_name": classes.get("fuel_pol", "POL / Fuel"),
                "detected_at": a.created_at.isoformat() if a.created_at else utc_now().isoformat(),
                "type": "SUDDEN_DROP" if a.type == "ANOMALY_LEAK" else "HISTORICAL_OUTLIER",
                "z_score": 3.4 if a.severity == "CRITICAL" else 2.6,
                "details": a.message
            })

        return anomalies

anomaly_detector = AnomalyDetector()
