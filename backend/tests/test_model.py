from fastapi.testclient import TestClient

from app import assumptions
from app.main import app

client = TestClient(app)


def test_model_lists_every_section_and_price():
    body = client.get("/model").json()
    assert [s["id"] for s in body["sections"]] == [
        "servers", "database", "cache-queue", "availability", "scores", "defaults",
    ]
    assert {p["component"] for p in body["prices"]} == {
        "API server", "Load balancer", "Database primary", "Database replica",
        "Cache", "Queue", "Storage",
    }
    assert body["region"] == assumptions.PRICING_REGION
    assert body["limitations"] and body["not_included"]


def test_model_reads_live_assumptions(monkeypatch):
    monkeypatch.setattr(assumptions, "RPS_PER_SERVER", 777)
    body = client.get("/model").json()
    servers = next(s for s in body["sections"] if s["id"] == "servers")
    assert any("777" in p["value"] for p in servers["params"])
    assert any("777" in f for f in servers["formulas"])


def test_model_prices_match_the_cost_engine():
    body = client.get("/model").json()
    by_name = {p["component"]: p["monthly_usd"] for p in body["prices"]}
    assert by_name["API server"] == assumptions.PRICING["api_server"]
    assert by_name["Storage"] == assumptions.PRICING["storage_per_gb"]