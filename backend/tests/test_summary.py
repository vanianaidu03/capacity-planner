from fastapi.testclient import TestClient

from app import assumptions
from app.ai.provider import AIUnavailable
from app.ai.summary import Summary, explain_plan
from app.engine.planner import plan
from app.main import app
from app.schemas import PlannerInput

FAKE = {
    "api_server": 30, "load_balancer": 20, "db_primary": 50,
    "db_replica": 50, "cache": 30, "queue": 10, "storage_per_gb": 0.1,
}
BODY = {"app_name": "Food Delivery", "users": 500_000, "peak_rps": 3000,
        "read_write_ratio": 80, "storage_gb": 500, "needs_async_processing": True}
INP = PlannerInput(**BODY)


class FakeProvider:
    def __init__(self, result=None, error=None):
        self.result, self.error = result, error

    def generate_json(self, system, prompt, schema):
        if self.error:
            raise self.error
        return self.result


def make_plan():
    return plan(INP, pricing=FAKE)      # total cost with these prices is 510


def good_summary():
    return Summary(
        headline="Food Delivery needs 10 API servers and costs about $510 per month.",
        key_points=["The cache absorbs about 80% of reads.",
                    "Availability is estimated at 99.99%."],
        tradeoffs=["The cache adds cost and needs invalidation."],
        risks=[],
    )


def test_grounded_ai_summary_is_accepted():
    out = explain_plan(INP, make_plan(), FakeProvider(result=good_summary()))
    assert out.source == "ai"
    assert out.summary.headline.startswith("Food Delivery")


def test_invented_number_falls_back_to_template():
    bad = good_summary().model_copy(
        update={"headline": "Food Delivery costs about $900 per month."}
    )
    out = explain_plan(INP, make_plan(), FakeProvider(result=bad))
    assert out.source == "template"
    assert "510" in out.summary.headline


def test_ai_failure_uses_template():
    out = explain_plan(INP, make_plan(), FakeProvider(error=AIUnavailable("overloaded")))
    assert out.source == "template"
    assert out.summary.key_points


def test_no_provider_uses_template():
    assert explain_plan(INP, make_plan(), None).source == "template"


def test_explain_endpoint(monkeypatch):
    monkeypatch.setattr(assumptions, "PRICING", FAKE)
    monkeypatch.setattr("app.main.get_provider", lambda: None)
    r = TestClient(app).post("/explain", json=BODY)
    assert r.status_code == 200
    assert r.json()["source"] == "template"
    assert r.json()["plan"]["architecture"]["api_servers"] == 10