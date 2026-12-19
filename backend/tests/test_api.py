from fastapi.testclient import TestClient

from app import assumptions
from app.main import app

client = TestClient(app)

FAKE = {
    "api_server": 30, "load_balancer": 20, "db_primary": 50,
    "db_replica": 50, "cache": 30, "queue": 10, "storage_per_gb": 0.1,
}
PAYLOAD = {"users": 500_000, "peak_rps": 3000, "read_write_ratio": 80,
           "storage_gb": 500, "needs_async_processing": True}


def test_plan_returns_full_result(monkeypatch):
    monkeypatch.setattr(assumptions, "PRICING", FAKE)
    r = client.post("/plan", json=PAYLOAD)
    assert r.status_code == 200
    body = r.json()
    assert body["architecture"]["api_servers"] == 10
    assert body["cost"]["total_monthly_usd"] > 0
    assert body["explanations"]
    assert 0 <= body["scores"]["scalability"] <= 100


def test_plan_rejects_invalid_input():
    r = client.post("/plan", json={**PAYLOAD, "read_write_ratio": 150})
    assert r.status_code == 422


def test_plan_reports_missing_prices(monkeypatch):
    monkeypatch.setattr(assumptions, "PRICING", {})
    assert client.post("/plan", json=PAYLOAD).status_code == 503