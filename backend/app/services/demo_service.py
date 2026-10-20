import time
from typing import Dict, Any, List
from datetime import datetime, timezone, timedelta
from sqlalchemy.orm import Session
from app.models.models import (
    RoadEdge, Alert, MovementPlan, StockLevel, Location
)
from app.db.seed import seed_database
from app.services.audit import record_audit
from app.optimizer.routing_optimizer import routing_optimizer
from app.websocket.manager import ws_manager

class DemoService:
    def __init__(self):
        self.active_events: List[str] = []
        self.affected_locations: List[str] = []

    def inject_event(
        self,
        db: Session,
        event_type: str,
        user: str = "system",
        target_location_id: str = "post_alpha",
        target_edge_id: str = "edge_kestrel_pass"
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)

        if event_type == "road_closure":
            # 1. Close single-point-of-failure road
            edge = db.query(RoadEdge).filter(RoadEdge.id == target_edge_id).first()
            if edge:
                edge.status = "closed"
                edge.risk_score = 0.95
                db.commit()

            # 2. Trigger CRITICAL alert for Post Alpha
            alert = Alert(
                severity="CRITICAL",
                type="ROAD_CLOSURE",
                location_id=target_location_id,
                message=f"CRITICAL: {edge.name if edge else target_edge_id} closed due to severe winter blizzard. Single road access severed. Kerosene DoS (20.7d) < Required Reserve (22d). Disruption imminent.",
                reason="Pass blocked by avalanches. Normal truck convoys cannot pass.",
                recommended_action="Emergency resupply required via Tactical Helicopter or Mountain Porter column.",
                created_at=now,
                is_acknowledged=False
            )
            db.add(alert)
            db.commit()

            # 3. Auto-generate draft movement plan prioritizing Post Alpha using Helicopter or Porter
            plan = routing_optimizer.generate_movement_plan(
                db=db,
                target_locations=[target_location_id],
                closed_edge_ids=[target_edge_id],
                urgency_filter="critical"
            )
            plan.notes = f"Emergency blizzard failover plan for {target_location_id}. Air / Porter dispatch activated."
            db.commit()

            self.active_events.append("road_closure")
            if target_location_id not in self.affected_locations:
                self.affected_locations.append(target_location_id)

            record_audit(
                db=db,
                user=user,
                action="DEMO_INJECT_ROAD_CLOSURE",
                details={"edge_id": target_edge_id, "location_id": target_location_id, "plan_id": plan.id}
            )

            return {
                "event": "road_closure",
                "status": "injected",
                "affected_edge": target_edge_id,
                "affected_location": target_location_id,
                "alert_created": alert.id,
                "auto_generated_plan_id": plan.id,
                "message": f"Blizzard closure on {target_edge_id} injected. Post Alpha flagged CRITICAL. Failover movement plan auto-generated."
            }

        elif event_type == "fuel_leak":
            # 55% sudden drop in fuel at target location
            stock = db.query(StockLevel).filter(
                StockLevel.location_id == target_location_id,
                StockLevel.class_id == "fuel_pol"
            ).order_by(StockLevel.timestamp.desc()).first()

            if stock:
                new_qty = round(stock.quantity * 0.45, 1)
                leak_entry = StockLevel(
                    location_id=target_location_id,
                    class_id="fuel_pol",
                    quantity=new_qty,
                    timestamp=now,
                    source="iot"
                )
                db.add(leak_entry)

            alert = Alert(
                severity="WARNING",
                type="ANOMALY_LEAK",
                location_id=target_location_id,
                message=f"Rapid tank pressure loss detected at {target_location_id}. Fuel dropped to {new_qty if stock else 500} L.",
                reason="IoT sensor detected 55% volume drop in 15 minutes.",
                recommended_action="Inspect storage bladders and isolate line.",
                created_at=now,
                is_acknowledged=False
            )
            db.add(alert)
            db.commit()

            self.active_events.append("fuel_leak")
            if target_location_id not in self.affected_locations:
                self.affected_locations.append(target_location_id)

            record_audit(
                db=db,
                user=user,
                action="DEMO_INJECT_FUEL_LEAK",
                details={"location_id": target_location_id, "new_quantity": new_qty if stock else 0}
            )

            return {
                "event": "fuel_leak",
                "status": "injected",
                "location_id": target_location_id,
                "message": f"Fuel leak simulated at {target_location_id}."
            }

        elif event_type == "cold_snap":
            alert = Alert(
                severity="WARNING",
                type="COLD_SNAP",
                location_id="post_alpha",
                message="Sub-zero arctic front moving through sector. Temperatures dropping to -32°C. Fuel & battery consumption expected to increase by 45%.",
                reason="Severe cold front alert from meteorology station.",
                recommended_action="Activate pre-heating protocols and adjust heating scale buffers.",
                created_at=now,
                is_acknowledged=False
            )
            db.add(alert)
            db.commit()
            self.active_events.append("cold_snap")

            return {
                "event": "cold_snap",
                "status": "injected",
                "message": "Cold snap alert and consumption increase injected."
            }

        elif event_type == "strength_surge":
            loc = db.query(Location).filter(Location.id == target_location_id).first()
            if loc:
                loc.strength = int(loc.strength * 1.5)
                db.commit()

            alert = Alert(
                severity="WATCH",
                type="SHORTAGE",
                location_id=target_location_id,
                message=f"Troop reinforcement arrived at {target_location_id}. Strength surged by +50%.",
                reason="Surge deployment in forward sector.",
                recommended_action="Re-evaluate daily rations and water scales.",
                created_at=now,
                is_acknowledged=False
            )
            db.add(alert)
            db.commit()
            self.active_events.append("strength_surge")

            return {
                "event": "strength_surge",
                "status": "injected",
                "message": f"Strength surge applied at {target_location_id}."
            }

        elif event_type == "iot_outage":
            self.active_events.append("iot_outage")
            return {
                "event": "iot_outage",
                "status": "injected",
                "message": "IoT sensor gateway outage simulated. Telemetry buffering offline."
            }

        return {"event": event_type, "status": "unknown_event"}

    def reset_demo(self, db: Session, user: str = "system") -> float:
        t0 = time.time()

        # 1. Re-open all road edges
        db.query(RoadEdge).update({RoadEdge.status: "open", RoadEdge.risk_score: 0.08})

        # 2. Reset Alert states: remove demo blizzard & cold snap alerts
        db.query(Alert).filter(Alert.type.in_(["ROAD_CLOSURE", "COLD_SNAP", "SHORTAGE"])).delete(synchronize_session=False)

        # 3. Clean up draft plans created during simulation
        from app.models.models import PlanLeg
        db.query(PlanLeg).filter(PlanLeg.plan_id.in_(
            db.query(MovementPlan.id).filter(MovementPlan.status == "draft")
        )).delete(synchronize_session=False)
        db.query(MovementPlan).filter(MovementPlan.status == "draft").delete(synchronize_session=False)

        # 4. Reset location strengths to baseline
        loc_alpha = db.query(Location).filter(Location.id == "post_alpha").first()
        if loc_alpha:
            loc_alpha.strength = 120

        # 5. Restore Post Alpha kerosene stock
        alpha_stock = db.query(StockLevel).filter(
            StockLevel.location_id == "post_alpha",
            StockLevel.class_id == "fuel_pol"
        ).order_by(StockLevel.timestamp.desc()).first()
        if alpha_stock:
            alpha_stock.quantity = 3000.0

        db.commit()

        # 6. Restore the synthetic canteen network and clear supply proposals
        from app.db.seed_supply import seed_supply_network
        seed_supply_network(db, reset=True)

        self.active_events = []
        self.affected_locations = []
        duration = round(time.time() - t0, 3)

        record_audit(
            db=db,
            user=user,
            action="DEMO_RESET",
            details={"duration_seconds": duration}
        )
        return duration

    def get_status(self) -> Dict[str, Any]:
        state = "NORMAL"
        if "road_closure" in self.active_events:
            state = "CRITICAL_DRIFT"
        elif len(self.active_events) > 0:
            state = "DISRUPTED"

        return {
            "demo_active": len(self.active_events) > 0,
            "active_events": self.active_events,
            "affected_locations": self.affected_locations,
            "system_state": state
        }

demo_service = DemoService()
