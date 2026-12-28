from fastapi.testclient import TestClient

from app import assumptions
from app.engine.reviewer import Design
from app.engine.stress import StressRequest, run_stress
from app.main import app
from app.schemas import PlannerInput

FAKE = {
    "api_server": 30, "load_balancer": 20, "db_primary": 50,
    "db_replica": 50, "cache": 30, "queue": 10, "storage_per_gb": 0.1,
}
BODY = {"app_name": "Food Delivery", "users": 500_000, "peak_rps": 3000,
        "read_write_ratio": 80, "storage_gb": 500, "needs_async_processing": True}
INP = PlannerInput(**BODY)
client = TestClient(app)


def test_sized_design_holds_then_breaks_as_traffic_grows():
    first, last = run_stress(StressRequest(inputs=INP, levels=[3000, 30000]), pricing=FAKE)
    assert first.review.score == 100
    assert first.review.findings == []
    assert last.review.score < first.review.score
    assert any(f.severity == "critical" for f in last.review.findings)
    assert last.review.architecture.api_servers == 10     # the design stays fixed
    assert last.review.recommended.api_servers == 100     # what traffic now needs


def test_levels_are_sorted_and_deduplicated():
    points = run_stress(StressRequest(inputs=INP, levels=[30000, 3000, 3000]), pricing=FAKE)
    assert [p.rps for p in points] == [3000, 30000]


def test_explicit_design_is_used():
    weak = Design(load_balancers=1, api_servers=4, cache=False, db_replicas=0, queue=False)
    [point] = run_stress(StressRequest(inputs=INP, levels=[3000], design=weak), pricing=FAKE)
    assert point.review.score == 30


def test_stress_endpoint(monkeypatch):
    monkeypatch.setattr(assumptions, "PRICING", FAKE)
    r = client.post("/stress", json={"inputs": BODY, "levels": [3000, 6000, 30000]})
    assert r.status_code == 200
    assert [p["rps"] for p in r.json()] == [3000, 6000, 30000]


def test_stress_rejects_bad_levels():
    assert client.post("/stress", json={"inputs": BODY, "levels": []}).status_code == 422
    assert client.post("/stress", json={"inputs": BODY, "levels": [0]}).status_code == 422


def test_stress_rejects_absurd_starting_traffic(monkeypatch):
    monkeypatch.setattr(assumptions, "PRICING", FAKE)
    big = {**BODY, "peak_rps": 900_000}
    assert client.post("/stress", json={"inputs": big, "levels": [1000]}).status_code == 422
    
def test_limits_report_what_scaling_cannot_fix():
    first, last = run_stress(StressRequest(inputs=INP, levels=[3000, 30000]), pricing=FAKE)
    assert first.review.limits == []
    assert any("Database writes" in m for m in last.review.limits)