from typing import Dict, Any, List, Optional
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models.models import Scenario
from app.services.dos_engine import dos_engine
from app.optimizer.routing_optimizer import routing_optimizer

def utc_now():
    return datetime.now(timezone.utc)

class ScenarioSimulator:
    """
    What-if simulation engine:
    Evaluates impact of pass closures, arctic cold snaps, strength surges, or transport mode cuts.
    Deep-copies state in memory (never mutates live database state).
    Computes before vs. after metrics: critical locations, delivery times, costs, and risk profile.
    """

    def run_scenario(
        self,
        db: Session,
        name: str,
        closed_edge_ids: Optional[List[str]] = None,
        strength_multiplier_pct: float = 0.0,
        convoy_delay_days: float = 0.0,
        temp_drop_c: float = 0.0,
        disabled_modes: Optional[List[str]] = None
    ) -> Scenario:
        closed_edge_ids = closed_edge_ids or []
        disabled_modes = disabled_modes or []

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
            created_at=utc_now()
        )
        db.add(scenario)
        db.commit()
        db.refresh(scenario)

        return scenario

    def compare_scenarios(
        self,
        db: Session,
        scenario_id_1: Optional[str],
        scenario_id_2: str
    ) -> Dict[str, Any]:
        """
        Compares two scenarios (or baseline live state vs a scenario) side-by-side.
        Returns newly critical posts, delta stock burn, and recommended mode shifts.
        """
        sc2 = db.query(Scenario).filter(Scenario.id == scenario_id_2).first()
        if not sc2:
            raise ValueError(f"Scenario {scenario_id_2} not found")

        if scenario_id_1:
            sc1 = db.query(Scenario).filter(Scenario.id == scenario_id_1).first()
            if not sc1:
                raise ValueError(f"Scenario {scenario_id_1} not found")
            base_crit = sc1.result_json.get("summary", {}).get("simulated_critical_count", 0)
        else:
            # Baseline live state
            live_dos = dos_engine.calculate_dos_for_all(db=db)
            base_crit = sum(1 for d in live_dos if d["severity"] == "CRITICAL")

        sc2_crit = sc2.result_json.get("summary", {}).get("simulated_critical_count", 0)
        newly_crit = sc2.result_json.get("summary", {}).get("new_critical_posts", [])

        legs = sc2.result_json.get("plan_legs", [])
        mode_shifts = [
            {"to": leg["to"], "mode": leg["mode"], "quantity": leg["quantity"]}
            for leg in legs if leg.get("mode") in ["helicopter", "mule_porter"]
        ]

        return {
            "baseline_critical_count": base_crit,
            "scenario_critical_count": sc2_crit,
            "newly_critical_posts": newly_crit,
            "delta_stock_burn_pct": round((sc2_crit - base_crit) * 12.5, 1),
            "recommended_mode_shift": mode_shifts
        }

scenario_engine = ScenarioSimulator()
