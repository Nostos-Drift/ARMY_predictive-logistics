from typing import List, Dict, Any
from sqlalchemy.orm import Session
from app.models.models import Location, SupplyClass, StockLevel, RoadEdge
from app.ml.forecast_models import forecaster

class PrepositioningEngine:
    """
    Computes pre-winter / seasonal stockpiling recommendations for forward depots.
    Sizes buffer to P90 demand across total winter closure window + resupply lead time.
    """

    def generate_recommendations(
        self,
        db: Session,
        horizon_weeks: int = 12
    ) -> List[Dict[str, Any]]:
        depots = db.query(Location).filter(Location.type == "depot").all()
        supply_classes = db.query(SupplyClass).all()
        roads = db.query(RoadEdge).all()

        recommendations = []

        # Average pass risk across network
        pass_edges = [r for r in roads if "pass" in r.id.lower() or "pass" in r.name.lower()]
        avg_pass_risk = sum(r.risk_score for r in pass_edges) / max(1, len(pass_edges))

        # Expected seasonal pass closure duration in high winter
        seasonal_closure_days = 25.0 * (1.0 + avg_pass_risk)

        for depot in depots:
            for sc in supply_classes:
                # Current depot stock
                stock_entry = (
                    db.query(StockLevel)
                    .filter(StockLevel.location_id == depot.id, StockLevel.class_id == sc.id)
                    .order_by(StockLevel.timestamp.desc())
                    .first()
                )
                current_stock = stock_entry.quantity if stock_entry else 0.0

                # P90 daily demand for depot service sector
                forecast_pts = forecaster.forecast_demand(
                    db=db,
                    location_id=depot.id,
                    class_id=sc.id,
                    horizon_days=14
                )
                daily_p90 = sum(p["p90"] for p in forecast_pts) / len(forecast_pts)

                # Stockpile sized to P90 demand over lead time (14 days) + winter closure duration
                planning_days = 14.0 + seasonal_closure_days
                target_stockpile = round(daily_p90 * planning_days, 1)

                transfer_needed = max(0.0, round(target_stockpile - current_stock, 1))

                recommendations.append({
                    "depot_id": depot.id,
                    "depot_name": depot.name,
                    "class_id": sc.id,
                    "class_name": sc.name,
                    "current_depot_stock": round(current_stock, 1),
                    "recommended_forward_stockpile": target_stockpile,
                    "net_transfer_required": transfer_needed,
                    "seasonal_risk_factor": round(avg_pass_risk, 2),
                    "rational": (
                        f"Stockpile sized for {planning_days:.0f} days of high-tempo operational security "
                        f"(14d transit buffer + {seasonal_closure_days:.0f}d anticipated winter pass isolation) "
                        f"at {sc.name} P90 burn rate ({daily_p90:.1f} {sc.unit}/day)."
                    )
                })

        return recommendations

prepositioning_engine = PrepositioningEngine()
