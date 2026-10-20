from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session
from app.models.models import Location, SupplyClass, StockLevel, RoadEdge, SystemConfig
from app.ml.forecast_models import forecaster

class DoSEngine:
    """
    Computes Days of Supply (DoS) dynamically across all locations and supply classes.
    Evaluates vulnerability against lead times, road closure probabilities, and terrain disruption risks.
    """

    def calculate_dos_for_all(
        self,
        db: Session,
        simulated_closures: Optional[Dict[str, float]] = None, # edge_id -> expected_closure_days
        simulated_edge_risks: Optional[Dict[str, float]] = None, # edge_id -> risk_score (0.0 - 1.0)
        location_ids: Optional[List[str]] = None # restrict to these locations (None = all)
    ) -> List[Dict[str, Any]]:
        simulated_closures = simulated_closures or {}
        simulated_edge_risks = simulated_edge_risks or {}

        # Fetch system configs
        configs = {cfg.key: float(cfg.value) for cfg in db.query(SystemConfig).all() if cfg.value.replace('.', '', 1).isdigit()}
        crit_thresh = configs.get("dos_critical_threshold", 7.0)
        warn_thresh = configs.get("dos_warning_threshold", 14.0)
        watch_thresh = configs.get("dos_watch_threshold", 21.0)
        default_lead_time = configs.get("default_lead_time_days", 5.0)
        post_alpha_lead_time = configs.get("post_alpha_lead_time_days", 12.0)

        # Retrieve roads to find closure risks on access edges
        roads = db.query(RoadEdge).all()
        road_map = {r.id: r for r in roads}

        loc_query = db.query(Location)
        if location_ids is not None:
            loc_query = loc_query.filter(Location.id.in_(location_ids))
        locations = loc_query.all()
        supply_classes = db.query(SupplyClass).all()

        results = []

        for loc in locations:
            # Skip transit nodes or depots if only evaluating forward posts or calculate all
            is_forward = loc.type == "forward_post"

            # Lead time calculation based on location remoteness
            if loc.id == "post_alpha":
                lead_time = post_alpha_lead_time
            elif loc.altitude_m > 4500:
                lead_time = 10.0
            elif loc.altitude_m > 3800:
                lead_time = 7.0
            elif loc.type == "depot":
                lead_time = 2.0
            else:
                lead_time = default_lead_time

            # Compute access road closure risk and expected closure duration
            # Check edges that connect to this location
            access_edges = [r for r in roads if r.to_node == loc.id or r.from_node == loc.id]
            max_risk = 0.0
            expected_closure_days = 0.0

            for edge in access_edges:
                edge_risk = simulated_edge_risks.get(edge.id, edge.risk_score)
                sim_closure = simulated_closures.get(edge.id, 0.0)

                if edge.id in simulated_closures:
                    expected_closure_days = max(expected_closure_days, sim_closure)
                    max_risk = max(max_risk, edge_risk)
                elif edge.status == "closed":
                    expected_closure_days = max(expected_closure_days, 10.0)
                    max_risk = max(max_risk, 0.95)
                elif edge_risk > max_risk:
                    max_risk = edge_risk
                    # Risk-weighted expected closure duration: e.g. 10 days potential closure * risk
                    expected_closure_days = max(expected_closure_days, edge_risk * 10.0)

            required_reserve_days = lead_time + expected_closure_days

            for sc in supply_classes:
                # Get latest stock
                stock_entry = (
                    db.query(StockLevel)
                    .filter(StockLevel.location_id == loc.id, StockLevel.class_id == sc.id)
                    .order_by(StockLevel.timestamp.desc())
                    .first()
                )
                current_stock = stock_entry.quantity if stock_entry else 0.0

                # 7-day forecast to calculate average daily demand
                forecast_points = forecaster.forecast_demand(
                    db=db,
                    location_id=loc.id,
                    class_id=sc.id,
                    horizon_days=7
                )
                daily_p50 = max(0.1, sum(p["p50"] for p in forecast_points) / len(forecast_points))
                daily_p90 = max(0.1, sum(p["p90"] for p in forecast_points) / len(forecast_points))

                dos_p50 = round(current_stock / daily_p50, 1)
                dos_p90 = round(current_stock / daily_p90, 1)

                # Severity classification:
                # Critical rule: flag CRITICAL if DoS < lead_time_days + expected_closure_days
                if dos_p50 < required_reserve_days or (is_forward and dos_p50 < crit_thresh):
                    severity = "CRITICAL"
                    explanation = (
                        f"CRITICAL DEFICIT: Current DoS ({dos_p50} d) is below required security reserve "
                        f"({required_reserve_days:.1f} d = lead time {lead_time:.0f} d + closure risk {expected_closure_days:.1f} d). "
                        f"Immediate convoy dispatch or air drop required."
                    )
                elif dos_p50 < required_reserve_days * 1.25 or (is_forward and dos_p50 < warn_thresh):
                    severity = "WARNING"
                    explanation = (
                        f"WARNING: Current DoS ({dos_p50} d) approaching minimum tactical buffer. "
                        f"Reserve requirement is {required_reserve_days:.1f} days."
                    )
                elif dos_p50 < required_reserve_days * 1.6 or (is_forward and dos_p50 < watch_thresh):
                    severity = "WATCH"
                    explanation = f"WATCH: Stock level adequate ({dos_p50} d) but requires tracking."
                else:
                    severity = "OK"
                    explanation = f"SATISFACTORY: Stock sufficient ({dos_p50} d) exceeding {required_reserve_days:.1f} d threshold."

                # Recommended resupply quantity:
                # Sized to bring stock up to P90 demand over (lead_time + expected_closure_days + 7 days safety buffer)
                target_days = required_reserve_days + 7.0
                target_stock = target_days * daily_p90
                resupply_needed = max(0.0, round(target_stock - current_stock, 1))
                forecast_method = (forecast_points[0].get("explanation") or {}).get("method") if forecast_points else None

                results.append({
                    "location_id": loc.id,
                    "location_name": loc.name,
                    "location_type": loc.type,
                    "altitude_m": loc.altitude_m,
                    "strength": loc.strength,
                    "class_id": sc.id,
                    "class_name": sc.name,
                    "unit": sc.unit,
                    "current_stock": round(current_stock, 1),
                    "daily_demand_p50": round(daily_p50, 1),
                    "daily_demand_p90": round(daily_p90, 1),
                    "dos_p50": dos_p50,
                    "dos_p90": dos_p90,
                    "current_dos": dos_p50,
                    "burn_rate_per_day": round(daily_p50, 1),
                    "lead_time_days": round(lead_time, 1),
                    "closure_risk": round(max_risk, 2),
                    "expected_closure_days": round(expected_closure_days, 1),
                    "required_reserve_days": round(required_reserve_days, 1),
                    "severity": severity,
                    "recommended_resupply_qty": resupply_needed,
                    "explanation": explanation,
                    "status_reason": explanation,
                    "target_days": round(target_days, 1),
                    "target_stock": round(target_stock, 1),
                    "has_stock_reading": stock_entry is not None,
                    "stock_reading_id": stock_entry.id if stock_entry else None,
                    "stock_timestamp": stock_entry.timestamp.isoformat() if stock_entry and stock_entry.timestamp else None,
                    "stock_source": stock_entry.source if stock_entry else None,
                    "forecast_method": forecast_method,
                    "forecast_horizon_days": 7
                })

        return results

dos_engine = DoSEngine()
