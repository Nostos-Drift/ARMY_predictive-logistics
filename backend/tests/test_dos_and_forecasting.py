import pytest
from app.core.database import SessionLocal
from app.models.models import Location, StockLevel
from app.services.dos_engine import dos_engine
from app.ml.forecast_models import forecaster

def test_dos_worked_example_and_critical_flag():
    """
    Test the specification's exact worked example:
    stock = 3000 L, demand = 145 L/day -> DoS about 21 days; lead time 12 days;
    P(closure)=0.7 with 10-day closure -> need 22 days > 21 -> CRITICAL, dispatch now.
    """
    # 1. Exact worked example rule verification
    stock = 3000.0
    demand = 145.0
    dos = stock / demand  # 20.69 days (~21 days)
    lead_time = 12.0
    expected_closure_days = 10.0
    required_reserve = lead_time + expected_closure_days  # 22.0 days

    # Critical rule: flag CRITICAL if DoS < lead_time_days + expected_closure_days
    is_critical = dos < required_reserve
    assert round(dos) == 21
    assert required_reserve == 22.0
    assert is_critical is True, "Must flag CRITICAL when DoS (21) < required reserve (22)"

    # 2. Dynamic engine test on database
    db = SessionLocal()
    try:
        # Simulate high-risk closure on Kestrel Pass with 10-day disruption
        sim_closures = {"edge_kestrel_pass": 15.0}  # Extended winter pass blockage
        sim_risks = {"edge_kestrel_pass": 0.85}
        disrupted_dos = dos_engine.calculate_dos_for_all(
            db=db,
            simulated_closures=sim_closures,
            simulated_edge_risks=sim_risks
        )
        post_alpha_pol_disrupted = next(
            item for item in disrupted_dos 
            if item["location_id"] == "post_alpha" and item["class_id"] == "fuel_pol"
        )
        
        # Verify required reserve accounts for lead time + closure days
        assert post_alpha_pol_disrupted["lead_time_days"] == 12.0
        assert post_alpha_pol_disrupted["expected_closure_days"] == 15.0
        assert post_alpha_pol_disrupted["required_reserve_days"] == 27.0
        # Post Alpha has ~20-29 days DoS, so with 27d required it flags CRITICAL or WARNING
        assert post_alpha_pol_disrupted["severity"] in ["CRITICAL", "WARNING"]
        assert post_alpha_pol_disrupted["recommended_resupply_qty"] > 0
    finally:
        db.close()

def test_demand_forecast_and_shap():
    """
    Test that demand forecasting produces P10 <= P50 <= P90
    and that SHAP/feature explainability is populated.
    """
    db = SessionLocal()
    try:
        forecast_points = forecaster.forecast_demand(
            db=db,
            location_id="post_alpha",
            class_id="fuel_pol",
            horizon_days=5
        )
        assert len(forecast_points) == 5
        for pt in forecast_points:
            assert pt["p10"] <= pt["p50"] <= pt["p90"]
            assert pt["p50"] > 0
            assert "explanation" in pt
            assert "summary" in pt["explanation"]
            assert len(pt["explanation"]["factors"]) > 0
    finally:
        db.close()
