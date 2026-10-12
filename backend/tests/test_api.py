import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_health_and_root():
    res = client.get("/")
    assert res.status_code == 200
    assert res.json()["status"] == "OPERATIONAL"

    res_health = client.get("/health")
    assert res_health.status_code == 200
    assert res_health.json()["status"] == "healthy"

def test_auth_login():
    # Valid login as planner
    res = client.post("/api/v1/auth/login", json={"username": "planner", "password": "planner123"})
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert data["role"] == "planner"

    # Invalid login
    res_bad = client.post("/api/v1/auth/login", json={"username": "planner", "password": "wrongpassword"})
    assert res_bad.status_code == 401

def test_locations_and_status():
    res = client.get("/api/v1/locations")
    assert res.status_code == 200
    locations = res.json()
    assert len(locations) >= 13  # 2 depots + 3 transit + 8 forward posts
    assert any(loc["id"] == "post_alpha" for loc in locations)

    # Location status for Post Alpha
    res_alpha = client.get("/api/v1/locations/post_alpha/status")
    assert res_alpha.status_code == 200
    data = res_alpha.json()
    assert data["location"]["id"] == "post_alpha"
    assert "dos_summary" in data

def test_dos_endpoint():
    res = client.get("/api/v1/dos")
    assert res.status_code == 200
    data = res.json()
    assert "total_locations" in data
    assert "critical_count" in data
    assert len(data["items"]) > 0

def test_forecast_endpoint():
    res = client.get("/api/v1/forecast?location_id=post_alpha&class_id=fuel_pol&horizon_days=7")
    assert res.status_code == 200
    data = res.json()
    assert data["location_id"] == "post_alpha"
    assert len(data["forecast_points"]) == 7
    first_pt = data["forecast_points"][0]
    assert first_pt["p10"] <= first_pt["p50"] <= first_pt["p90"]
    assert "explanation" in first_pt
    assert "summary" in first_pt["explanation"]

def test_movement_plan_and_approval():
    # Login as planner
    login_res = client.post("/api/v1/auth/login", json={"username": "planner", "password": "planner123"})
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Generate plan
    res_plan = client.post(
        "/api/v1/plan/generate",
        json={"target_locations": ["post_delta"], "urgency_filter": "all"},
        headers=headers
    )
    assert res_plan.status_code == 200
    plan = res_plan.json()
    assert plan["id"] is not None
    assert plan["status"] == "draft"

    # Approve plan
    res_app = client.post(f"/api/v1/plan/{plan['id']}/approve", headers=headers)
    assert res_app.status_code == 200
    approved_plan = res_app.json()
    assert approved_plan["status"] == "approved"
    assert approved_plan["approved_by"] is not None

def test_scenario_run():
    login_res = client.post("/api/v1/auth/login", json={"username": "planner", "password": "planner123"})
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    res = client.post(
        "/api/v1/scenario/run",
        json={
            "name": "Simulated Kestrel Pass Winter Blizzard",
            "closed_edge_ids": ["edge_kestrel_pass"],
            "temp_drop_c": -12.0,
            "strength_multiplier_pct": 0.0,
            "convoy_delay_days": 5.0,
            "disabled_modes": []
        },
        headers=headers
    )
    assert res.status_code == 200
    data = res.json()
    assert data["id"] is not None
    assert "summary" in data["results"]
    assert "baseline_critical_count" in data["results"]["summary"]

def test_prepositioning_and_learning_loop():
    res_prep = client.get("/api/v1/prepositioning?horizon_weeks=12")
    assert res_prep.status_code == 200
    prep_data = res_prep.json()
    assert len(prep_data["recommendations"]) > 0

    res_acc = client.get("/api/v1/analytics/forecast-accuracy")
    assert res_acc.status_code == 200
    assert len(res_acc.json()) > 0

    # Retrain endpoint
    login_res = client.post("/api/v1/auth/login", json={"username": "admin", "password": "admin123"})
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    res_retrain = client.post("/api/v1/models/retrain", headers=headers)
    assert res_retrain.status_code == 200
    assert res_retrain.json()["status"] == "success"
