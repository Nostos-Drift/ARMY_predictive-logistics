import pytest
from app.core.database import SessionLocal
from app.optimizer.routing_optimizer import routing_optimizer

def test_routing_optimizer_and_closure_failover():
    db = SessionLocal()
    try:
        # 1. Normal plan generation
        plan_normal = routing_optimizer.generate_movement_plan(
            db=db,
            target_locations=["post_bravo"],
            closed_edge_ids=[]
        )
        assert plan_normal.id is not None
        assert len(plan_normal.legs) > 0
        leg = plan_normal.legs[0]
        assert leg.mode == "truck"

        # 2. Closure of single point of failure pass: edge_kestrel_pass
        plan_blocked = routing_optimizer.generate_movement_plan(
            db=db,
            target_locations=["post_alpha"],
            closed_edge_ids=["edge_kestrel_pass"]
        )
        assert len(plan_blocked.legs) > 0
        # Post Alpha road is severed, so mode MUST be helicopter or mule_porter!
        alpha_legs = [leg for leg in plan_blocked.legs if leg.to_location_id == "post_alpha"]
        assert len(alpha_legs) > 0
        for leg in alpha_legs:
            assert leg.mode in ["helicopter", "mule_porter"], f"Expected air or porter failover, got {leg.mode}"
    finally:
        db.close()
