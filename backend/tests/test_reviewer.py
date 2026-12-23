import pytest
from fastapi.testclient import TestClient

from app import assumptions
from app.ai.provider import AIUnavailable
from app.ai.review import Critique, critique_design
from app.engine.reviewer import Design, review_design
from app.main import app
from app.schemas import PlannerInput

FAKE = {
    "api_server": 30, "load_balancer": 20, "db_primary": 50,
    "db_replica": 50, "cache": 30, "queue": 10, "storage_per_gb": 0.1,
}
BODY = {"app_name": "Food Delivery", "users": 500_000, "peak_rps": 3000,
        "read_write_ratio": 80, "storage_gb": 500, "needs_async_processing": True}
INP = PlannerInput(**BODY)

WEAK = Design(load_balancers=0, api_servers=1, cache=False, db_replicas=0, queue=False)
GOOD = Design(load_balancers=1, api_servers=10, cache=True, db_replicas=1, queue=True)


class FakeProvider:
    def __init__(self, result=None, error=None):
        self.result, self.error = result, error

    def generate_json(self, system, prompt, schema):
        if self.error:
            raise self.error
        return self.result


def test_weak_design_is_flagged():
    r = review_design(INP, WEAK, pricing=FAKE)
    critical = [f for f in r.findings if f.severity == "critical"]
    warnings = [f for f in r.findings if f.severity == "warning"]
    assert len(critical) == 4       # overloaded, one server, no load balancer, no replica
    assert len(warnings) == 2       # no cache, no queue
    assert r.score == 0
    assert r.recommended.api_servers == 10


def test_matching_design_is_clean():
    r = review_design(INP, GOOD, pricing=FAKE)
    assert r.findings == []
    assert r.score == 100
    assert r.changes == []
    assert r.cost.total_monthly_usd == pytest.approx(510)
    assert r.recommended_cost_usd == pytest.approx(510)


def test_changes_list_the_fixes():
    r = review_design(INP, WEAK, pricing=FAKE)
    assert any("API servers" in c for c in r.changes)
    assert "Add a cache." in r.changes


def test_grounded_ai_critique_is_accepted():
    good = Critique(verdict="This design cannot carry the traffic and has single points of failure.",
                    strengths=[], improvements=["Raise API servers from 1 to 10."])
    out = critique_design(INP, WEAK, FakeProvider(result=good), pricing=FAKE)
    assert out.source == "ai"


def test_invented_number_falls_back_to_template():
    bad = Critique(verdict="Needs work.", strengths=[],
                   improvements=["Use 777 API servers."])
    out = critique_design(INP, WEAK, FakeProvider(result=bad), pricing=FAKE)
    assert out.source == "template"
    assert "0 out of 100" in out.critique.verdict


def test_ai_failure_uses_template():
    out = critique_design(INP, WEAK, FakeProvider(error=AIUnavailable("busy")), pricing=FAKE)
    assert out.source == "template"


def test_review_endpoint(monkeypatch):
    monkeypatch.setattr(assumptions, "PRICING", FAKE)
    monkeypatch.setattr("app.main.get_provider", lambda: None)
    payload = {"inputs": BODY,
               "design": {"load_balancers": 0, "api_servers": 1, "cache": False,
                          "db_replicas": 0, "queue": False}}
    r = TestClient(app).post("/review", json=payload)
    assert r.status_code == 200
    assert r.json()["review"]["score"] == 0
    assert r.json()["source"] == "template"