from fastapi.testclient import TestClient

from app import assumptions
from app.main import app

FAKE = {
    "api_server": 30, "load_balancer": 20, "db_primary": 50,
    "db_replica": 50, "cache": 30, "queue": 10, "storage_per_gb": 0.1,
}
INPUTS = {"app_name": "Food Delivery", "users": 500_000, "peak_rps": 3000,
          "read_write_ratio": 80, "storage_gb": 500, "needs_async_processing": True}
WEAK = {"load_balancers": 1, "api_servers": 4, "cache": False, "db_replicas": 0, "queue": False}


def test_check_scores_a_weak_design_without_ai(monkeypatch):
    monkeypatch.setattr(assumptions, "PRICING", FAKE)

    def no_ai():
        raise AssertionError("/check must not use the AI")

    monkeypatch.setattr("app.main.get_provider", no_ai)
    r = TestClient(app).post("/check", json={"inputs": INPUTS, "design": WEAK})
    assert r.status_code == 200
    body = r.json()
    assert body["score"] == 30
    assert body["recommended"]["api_servers"] == 10
    assert len(body["findings"]) == 4


def test_check_rejects_an_invalid_design():
    design = {**WEAK, "api_servers": 0}
    r = TestClient(app).post("/check", json={"inputs": INPUTS, "design": design})
    assert r.status_code == 422