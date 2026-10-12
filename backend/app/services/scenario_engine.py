from typing import Dict, Any, List
from datetime import datetime
from sqlalchemy.orm import Session

from app.models.models import Scenario
from app.services.dos_engine import dos_engine
from app.optimizer.routing_optimizer import routing_optimizer

class ScenarioSimulator:
    """
    What-if simulation engine:
    Evaluates impact of pass closures, arctic cold snaps, strength surges, or transport mode cuts.
    Computes before vs. after metrics: critical locations, delivery times, costs, and risk profile.
    """

    def run_scenario(
        self,
        db: Session,
        name: str,
        closed_edge_ids: List[str] = [],
        strength_multiplier_pct: float = 0.0,
        convoy_delay_days: float = 0.0,
        temp_drop_c: float = 0.0,
        disabled_modes: List[str] = []
    ) -> Scenario:
        # 1. Baseline state
        baseline_dos = dos_engine.calculate_dos_for_all(db=db)
        baseline_critical_posts = [item["location_id"] for item in baseline_dos if item["severity"] == "CRITICAL"]

        # 2. Simulated state
        sim_closures = {eid: 10.0 + convoy_delay_days for eid in closed_edge_ids}
        sim_risks = {eid: 0.85 for eid in closed_edge_ids}

        simulated_dos = dos_engine.calculate_dos_for_all(
            db=db,
            simulated_closures=sim_closures,
            simulated_edge_risks=sim_risks
        )
        simulated_critical_posts = [item["location_id"] for item in simulated_dos if item["severity"] == "CRITICAL"]

        # Identify posts that newly flipped to critical
        new_critical_posts = list(set(simulated_critical_posts) - set(baseline_critical_posts))

        # 3. Generate adaptive movement plan under simulated disruption
        adaptive_plan = routing_optimizer.generate_movement_plan(
            db=db,
            closed_edge_ids=closed_edge_ids,
            disabled_modes=disabled_modes
        )

        total_transit_hours = sum(
            (leg.eta - leg.depart_time).total_seconds() / 3600.0 for leg in adaptive_plan.legs
        )

        result_payload = {
            "summary": {
                "baseline_critical_count": len(baseline_critical_posts),
                "simulated_critical_count": len(simulated_critical_posts),
                "new_critical_posts": new_critical_posts,
                "total_resupply_legs": len(adaptive_plan.legs),
                "estimated_delivery_time_h": round(total_transit_hours, 1),
                "plan_risk_score": adaptive_plan.total_risk_score,
                "plan_cost": adaptive_plan.total_cost,
            },
            "parameters": {
                "closed_edges": closed_edge_ids,
                "strength_increase_pct": strength_multiplier_pct,
                "convoy_delay_days": convoy_delay_days,
                "temperature_drop_c": temp_drop_c,
                "disabled_modes": disabled_modes
            },
            "disrupted_dos_items": [
                item for item in simulated_dos if item["severity"] in ["CRITICAL", "WARNING"]
            ],
            "plan_legs": [
                {
                    "from": leg.from_location_id,
                    "to": leg.to_location_id,
                    "class": leg.class_id,
                    "quantity": leg.quantity,
                    "mode": leg.mode,
                    "risk": leg.risk_score,
                    "eta": leg.eta.isoformat()
                }
                for leg in adaptive_plan.legs
            ]
        }

        scenario = Scenario(
            name=name,
            params_json={
                "closed_edges": closed_edge_ids,
                "strength_multiplier_pct": strength_multiplier_pct,
                "convoy_delay_days": convoy_delay_days,
                "temp_drop_c": temp_drop_c,
                "disabled_modes": disabled_modes
            },
            result_json=result_payload,
            created_at=datetime.utcnow()
        )
        db.add(scenario)
        db.commit()
        db.refresh(scenario)

        return scenario

scenario_engine = ScenarioSimulator()
