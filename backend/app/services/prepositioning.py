from typing import List, Dict, Any
from datetime import date, timedelta
from sqlalchemy.orm import Session
from app.models.models import Location, SupplyClass, StockLevel, RoadEdge
from app.ml.forecast_models import forecaster

class PrepositioningEngine:
    """
    Computes pre-winter / seasonal stockpiling recommendations for forward depots and posts.
    Sizes buffer to P90 demand across total winter closure window + resupply lead time.
    """

    def generate_prepositioning_plan(
        self,
        db: Session,
        horizon_weeks: int = 12
    ) -> Dict[str, Any]:
        depots = db.query(Location).filter(Location.type.in_(["depot", "forward_post"])).all()
        supply_classes = db.query(SupplyClass).all()
        roads = db.query(RoadEdge).all()

        pass_edges = [r for r in roads if "pass" in r.id.lower() or "pass" in r.name.lower()]
        avg_pass_risk = sum(r.risk_score for r in pass_edges) / max(1, len(pass_edges))
        seasonal_closure_days = 25.0 * (1.0 + avg_pass_risk)
        planning_days = horizon_weeks * 7.0

        recommendations = []
        total_cargo_weight = 0.0
        winter_cutoff = (date.today() + timedelta(days=int(planning_days))).isoformat()

        for loc in depots:
            for sc in supply_classes:
                stock_entry = (
                    db.query(StockLevel)
                    .filter(StockLevel.location_id == loc.id, StockLevel.class_id == sc.id)
                    .order_by(StockLevel.timestamp.desc())
                    .first()
                )
                current_stock = stock_entry.quantity if stock_entry else 0.0

                forecast_pts = forecaster.forecast_demand(
                    db=db,
                    location_id=loc.id,
                    class_id=sc.id,
                    horizon_days=7
                )
                daily_p90 = sum(p["p90"] for p in forecast_pts) / len(forecast_pts)

                projected_demand = round(daily_p90 * planning_days, 1)
                winter_buffer = round(daily_p90 * seasonal_closure_days, 1)
                target_stockpile = projected_demand + winter_buffer

                preposition_qty = max(0.0, round(target_stockpile - current_stock, 1))
                if preposition_qty > 0:
                    total_cargo_weight += preposition_qty

                space_ok = current_stock + preposition_qty <= loc.storage_capacity
                priority = "HIGH" if loc.type == "forward_post" and loc.altitude_m > 4000 else "MEDIUM"

                recommendations.append({
                    "location_id": loc.id,
                    "location_name": loc.name,
                    "class_id": sc.id,
                    "class_name": sc.name,
                    "unit": sc.unit,
                    "current_stock": round(current_stock, 1),
                    "storage_capacity": loc.storage_capacity,
                    "projected_demand_p90": projected_demand,
                    "winter_buffer_qty": winter_buffer,
                    "recommended_preposition_qty": preposition_qty,
                    "space_available_ok": space_ok,
                    "priority": priority
                })

        return {
            "horizon_weeks": horizon_weeks,
            "winter_cutoff_date": winter_cutoff,
            "total_cargo_weight_kg": round(total_cargo_weight, 1),
            "recommendations": recommendations
        }

    # Alias for backward compatibility
    def generate_recommendations(self, db: Session, horizon_weeks: int = 12):
        return self.generate_prepositioning_plan(db, horizon_weeks)["recommendations"]

prepositioning_engine = PrepositioningEngine()
