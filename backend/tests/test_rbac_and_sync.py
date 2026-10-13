import pytest
import uuid
from datetime import datetime, timezone
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

@pytest.fixture
def planner_token():
    res = client.post("/api/v1/auth/login", json={"username": "planner", "password": "planner123"})
    assert res.status_code == 200
    return res.json()["access_token"]

@pytest.fixture
def commander_token():
    res = client.post("/api/v1/auth/login", json={"username": "commander_alpha", "password": "alpha123"})
    assert res.status_code == 200
    return res.json()["access_token"]

@pytest.fixture
def admin_token():
    res = client.post("/api/v1/auth/login", json={"username": "admin", "password": "admin123"})
    assert res.status_code == 200
    return res.json()["access_token"]

def test_rbac_field_commander_boundary(commander_token, planner_token):
    cmd_headers = {"Authorization": f"Bearer {commander_token}"}
    planner_headers = {"Authorization": f"Bearer {planner_token}"}

    # 1. Commander can access their own location
    res_own = client.get("/api/v1/locations/post_alpha/status", headers=cmd_headers)
    assert res_own.status_code == 200
    assert res_own.json()["location"]["id"] == "post_alpha"

    # 2. Commander CANNOT access other forward posts (403 Forbidden)
    res_other = client.get("/api/v1/locations/post_bravo/status", headers=cmd_headers)
    assert res_other.status_code == 403
    assert res_other.json()["code"] == "FORBIDDEN"

    # 3. Commander CANNOT generate plans (role restriction)
    res_plan = client.post(
        "/api/v1/plan/generate",
        json={"target_locations": ["post_alpha"]},
        headers=cmd_headers
    )
    assert res_plan.status_code == 403

    # 4. Planner CAN access any location
    res_planner_bravo = client.get("/api/v1/locations/post_bravo/status", headers=planner_headers)
    assert res_planner_bravo.status_code == 200

def test_rbac_admin_controls(commander_token, planner_token, admin_token):
    cmd_headers = {"Authorization": f"Bearer {commander_token}"}
    planner_headers = {"Authorization": f"Bearer {planner_token}"}
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # Non-admin cannot access admin endpoints
    assert client.get("/api/v1/admin/config", headers=cmd_headers).status_code == 403
    assert client.get("/api/v1/admin/config", headers=planner_headers).status_code == 403

    # Admin can read and update config
    res_cfg = client.get("/api/v1/admin/config", headers=admin_headers)
    assert res_cfg.status_code == 200
    configs = res_cfg.json()
    assert isinstance(configs, list)

    # Admin can view audit logs
    res_audit = client.get("/api/v1/admin/audit", headers=admin_headers)
    assert res_audit.status_code == 200

def test_manual_stock_rbac(commander_token):
    cmd_headers = {"Authorization": f"Bearer {commander_token}"}

    # Commander for post_alpha posting to post_alpha: ALLOWED
    res_alpha = client.post(
        "/api/v1/stock/manual",
        json={
            "location_id": "post_alpha",
            "class_id": "rations_food",
            "quantity": 450.0,
            "remarks": "Weekly field ration manual audit"
        },
        headers=cmd_headers
    )
    assert res_alpha.status_code == 200
    assert res_alpha.json()["quantity"] == 450.0

    # Commander for post_alpha trying to submit manual stock for post_charlie: FORBIDDEN
    res_charlie = client.post(
        "/api/v1/stock/manual",
        json={
            "location_id": "post_charlie",
            "class_id": "rations_food",
            "quantity": 300.0,
            "remarks": "Unauthorized cross-post submission"
        },
        headers=cmd_headers
    )
    assert res_charlie.status_code == 403

def test_sync_push_and_pull(commander_token):
    headers = {"Authorization": f"Bearer {commander_token}"}
    idempotency_key = f"sync-test-{uuid.uuid4().hex[:12]}"

    push_payload = {
        "items": [
            {
                "idempotency_key": idempotency_key,
                "client_id": "commander_alpha",
                "action": "MANUAL_STOCK",
                "client_timestamp": datetime.now(timezone.utc).isoformat(),
                "payload": {
                    "location_id": "post_alpha",
                    "class_id": "water_drinking",
                    "quantity": 2800.0,
                    "remarks": "Offline manual dip check"
                }
            }
        ]
    }

    # First push: successfully applied
    res1 = client.post("/api/v1/sync/push", json=push_payload, headers=headers)
    assert res1.status_code == 200
    data1 = res1.json()
    assert data1["processed_count"] == 1
    assert data1["results"][0]["status"] == "applied"

    # Second push with the same idempotency key: handled idempotently (deduplicated)
    res2 = client.post("/api/v1/sync/push", json=push_payload, headers=headers)
    assert res2.status_code == 200
    data2 = res2.json()
    assert data2["results"][0]["status"] == "duplicate"

    # Pull changes since an hour ago
    since_ts = datetime(2025, 1, 1, tzinfo=timezone.utc).isoformat()
    res_pull = client.get(f"/api/v1/sync/pull?since={since_ts}", headers=headers)
    assert res_pull.status_code == 200
    pull_data = res_pull.json()
    assert "stock_levels" in pull_data
    assert "alerts" in pull_data
    assert "server_timestamp" in pull_data
