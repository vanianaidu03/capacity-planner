import pytest
from fastapi.testclient import TestClient

from app import assumptions
from app.ai.practice import AIGrade, PointGrade, grade_answer
from app.ai.provider import AIUnavailable
from app.engine.practice import build_questions
from app.main import app
from app.schemas import PlannerInput

FAKE = {
    "api_server": 30, "load_balancer": 20, "db_primary": 50,
    "db_replica": 50, "cache": 30, "queue": 10, "storage_per_gb": 0.1,
}
FOOD_BODY = {"app_name": "Food Delivery", "users": 500_000, "peak_rps": 3000,
             "read_write_ratio": 80, "storage_gb": 500, "needs_async_processing": True}
FOOD = PlannerInput(**FOOD_BODY)
SMALL = PlannerInput(users=100_000, peak_rps=116, read_write_ratio=80, storage_gb=50)

GOOD_ANSWER = (
    "Each server handles about 500 requests per second, and we plan at 60 percent "
    "utilisation to leave headroom for spikes. We never run fewer than two servers because "
    "a single point of failure would take the app down."
)
WEAK_ANSWER = "I think it is because the traffic is large and we want to be safe."

client = TestClient(app)


class FakeProvider:
    def __init__(self, result=None, error=None):
        self.result, self.error = result, error

    def generate_json(self, system, prompt, schema):
        if self.error:
            raise self.error
        return self.result


def test_food_delivery_gets_every_question():
    ids = [q.id for q in build_questions(FOOD, FAKE)]
    assert ids == ["servers", "replica", "cache", "queue", "primary-fail", "growth", "write-limit"]


def test_small_app_gets_a_no_cache_question_and_no_queue():
    ids = [q.id for q in build_questions(SMALL, FAKE)]
    assert ids == ["servers", "replica", "no-cache", "primary-fail", "growth"]


def test_keyword_fallback_marks_a_good_answer():
    fb = grade_answer(FOOD, "servers", GOOD_ANSWER, None, FAKE)
    assert fb.source == "rules"
    assert fb.score == 100
    assert fb.missed == []


def test_keyword_fallback_marks_a_weak_answer():
    fb = grade_answer(FOOD, "servers", WEAK_ANSWER, None, FAKE)
    assert fb.score == 0
    assert len(fb.missed) == 3
    assert "500 requests per second" in fb.model_answer


def test_grounded_ai_marking_is_accepted():
    grade = AIGrade(
        points=[PointGrade(index=i, covered=i < 2) for i in range(3)],
        comment="Good start. Add what happens when a server fails.",
    )
    fb = grade_answer(FOOD, "servers", WEAK_ANSWER, FakeProvider(result=grade), FAKE)
    assert fb.source == "ai"
    assert fb.score == 67
    assert len(fb.covered) == 2 and len(fb.missed) == 1


def test_invented_number_in_the_comment_falls_back_to_keywords():
    grade = AIGrade(
        points=[PointGrade(index=i, covered=True) for i in range(3)],
        comment="You should run 777 servers.",
    )
    fb = grade_answer(FOOD, "servers", WEAK_ANSWER, FakeProvider(result=grade), FAKE)
    assert fb.source == "rules"
    assert fb.score == 0


def test_ai_marking_with_missing_points_falls_back():
    grade = AIGrade(points=[PointGrade(index=0, covered=True)], comment="Fine.")
    fb = grade_answer(FOOD, "servers", WEAK_ANSWER, FakeProvider(result=grade), FAKE)
    assert fb.source == "rules"


def test_ai_failure_falls_back_to_keywords():
    fb = grade_answer(FOOD, "servers", GOOD_ANSWER, FakeProvider(error=AIUnavailable("busy")), FAKE)
    assert fb.source == "rules"
    assert fb.score == 100


def test_unknown_question_is_rejected():
    with pytest.raises(ValueError):
        grade_answer(FOOD, "does-not-exist", GOOD_ANSWER, None, FAKE)


def test_questions_endpoint_does_not_leak_answers(monkeypatch):
    monkeypatch.setattr(assumptions, "PRICING", FAKE)
    r = client.post("/practice/questions", json={"inputs": FOOD_BODY})
    assert r.status_code == 200
    items = r.json()
    assert [q["id"] for q in items][:2] == ["servers", "replica"]
    assert all("model_answer" not in q and "points" not in q for q in items)
    assert all(q["point_count"] >= 1 for q in items)


def test_grade_endpoint(monkeypatch):
    monkeypatch.setattr(assumptions, "PRICING", FAKE)
    monkeypatch.setattr("app.main.get_provider", lambda: None)
    answer = (
        "Writes stop until a replica is promoted, but reads can continue from the replicas. "
        "It takes time and recent writes can be lost."
    )
    r = client.post(
        "/practice/grade",
        json={"inputs": FOOD_BODY, "question_id": "primary-fail", "answer": answer},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["source"] == "rules"
    assert body["score"] == 100
    assert body["model_answer"]


def test_grade_endpoint_rejects_a_tiny_answer(monkeypatch):
    monkeypatch.setattr(assumptions, "PRICING", FAKE)
    r = client.post(
        "/practice/grade",
        json={"inputs": FOOD_BODY, "question_id": "servers", "answer": "short"},
    )
    assert r.status_code == 422