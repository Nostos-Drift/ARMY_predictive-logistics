import pytest
import time
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

@pytest.fixture
def planner_headers():
    res = client.post("/api/v1/auth/login", json={"username": "planner", "password": "planner123"})
    assert res.status_code == 200
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}

def test_full_demo_story_e2e(planner_headers):
    """
    End-to-End Test of the Full Hackathon Demonstration Story:
    1. Baseline state: dashboard is mostly green.
    2. Inject blizzard road_closure on edge_kestrel_pass.
    3. Verify edge is closed, Post Alpha kerosene turns CRITICAL, Alert is created,
       and an emergency movement plan is auto-generated with helicopter/porter failover.
    4. Run scenario comparison (baseline vs disrupted blizzard).
    5. Approve the draft movement plan.
    6. Reset demo in < 5 seconds and verify state returns to baseline.
    """
    # 1. Reset demo to ensure clean deterministic start
    res_reset_init = client.post("/api/v1/demo/reset", headers=planner_headers)
    assert res_reset_init.status_code == 200

    # Verify baseline state is mostly green
    res_dos_base = client.get("/api/v1/dos", headers=planner_headers)
    assert res_dos_base.status_code == 200
    dos_data = res_dos_base.json()
    assert dos_data["critical_count"] == 0, "Baseline state should have zero critical items"

    # 2. Inject road closure on edge_kestrel_pass (the single point of failure)
    t0_inject = time.time()
    res_inject = client.post(
        "/api/v1/demo/inject",
        json={
            "event_type": "road_closure",
            "target_location_id": "post_alpha",
            "target_edge_id": "edge_kestrel_pass"
        },
        headers=planner_headers
    )
    inject_duration = time.time() - t0_inject
    assert res_inject.status_code == 200
    inject_data = res_inject.json()
    assert inject_data["status"] == "injected"
    assert inject_data["affected_edge"] == "edge_kestrel_pass"
    assert inject_data["affected_location"] == "post_alpha"
    assert "alert_created" in inject_data
    assert "auto_generated_plan_id" in inject_data
    auto_plan_id = inject_data["auto_generated_plan_id"]

    # 3. Verify Road status is closed
    res_routes = client.get("/api/v1/routes/graph", headers=planner_headers)
    assert res_routes.status_code == 200
    graph_geojson = res_routes.json()
    kestrel_features = [
        f for f in graph_geojson.get("features", [])
        if f.get("properties", {}).get("id") == "edge_kestrel_pass"
    ]
    assert len(kestrel_features) > 0
    assert kestrel_features[0]["properties"]["status"] == "closed"

    # Verify Alert is present and marked CRITICAL
    res_alerts = client.get("/api/v1/alerts?location_id=post_alpha", headers=planner_headers)
    assert res_alerts.status_code == 200
    alerts = res_alerts.json()
    critical_alerts = [a for a in alerts if a["severity"] == "CRITICAL" and a["location_id"] == "post_alpha"]
    assert len(critical_alerts) >= 1
    assert "blizzard" in critical_alerts[0]["message"].lower() or "closed" in critical_alerts[0]["message"].lower()

    # Verify Auto-generated Plan prioritizes Post Alpha and uses helicopter / mule_porter mode
    res_plan = client.get(f"/api/v1/plan/{auto_plan_id}", headers=planner_headers)
    assert res_plan.status_code == 200
    plan_data = res_plan.json()
    assert plan_data["status"] == "draft"
    legs = plan_data.get("legs", [])
    assert len(legs) > 0
    alpha_legs = [leg for leg in legs if leg["to_location_id"] == "post_alpha"]
    assert len(alpha_legs) > 0
    for leg in alpha_legs:
        assert leg["mode"] in ["helicopter", "mule_porter"], f"Mode must failover to air/porter when pass is closed, got {leg['mode']}"

    # 4. Run scenario comparison: "wait" vs "dispatch now"
    res_sc_run = client.post(
        "/api/v1/scenario/run",
        json={
            "name": "Scenario: Blizzard Prolonged Wait",
            "closed_edge_ids": ["edge_kestrel_pass"],
            "temp_drop_c": -15.0,
            "convoy_delay_days": 10.0
        },
        headers=planner_headers
    )
    assert res_sc_run.status_code == 200
    scenario_id = res_sc_run.json()["id"]

    res_compare = client.post(
        "/api/v1/scenario/compare",
        json={"scenario_id_1": None, "scenario_id_2": scenario_id},
        headers=planner_headers
    )
    assert res_compare.status_code == 200
    cmp_data = res_compare.json()
    assert cmp_data["scenario_critical_count"] >= 1
    assert "post_alpha" in cmp_data["newly_critical_posts"] or len(cmp_data["recommended_mode_shift"]) > 0

    # 5. Approve draft movement plan
    res_approve = client.post(f"/api/v1/plan/{auto_plan_id}/approve", headers=planner_headers)
    assert res_approve.status_code == 200
    approved_plan = res_approve.json()
    assert approved_plan["status"] == "approved"
    assert approved_plan["approved_by"] == "planner"

    # 6. POST /demo/reset and verify restoration takes < 5.0 seconds
    t0_reset = time.time()
    res_reset = client.post("/api/v1/demo/reset", headers=planner_headers)
    reset_duration = time.time() - t0_reset
    assert res_reset.status_code == 200
    assert reset_duration < 5.0, f"Reset must take < 5.0s, took {reset_duration:.2f}s"
    reset_data = res_reset.json()
    assert reset_data["status"] == "success"

    # Verify road edge is reopened and system is back to normal
    res_routes_after = client.get("/api/v1/routes/graph", headers=planner_headers)
    assert res_routes_after.status_code == 200
    kestrel_features_after = [
        f for f in res_routes_after.json().get("features", [])
        if f.get("properties", {}).get("id") == "edge_kestrel_pass"
    ]
    assert kestrel_features_after[0]["properties"]["status"] == "open"
