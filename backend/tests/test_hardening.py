from fastapi.testclient import TestClient

from app import main
from app.ai.parser import ParsedInput
from app.hardening import TTLCache
from app.main import app

client = TestClient(app)


class CountingProvider:
    def __init__(self):
        self.calls = 0

    def generate_json(self, system, prompt, schema):
        self.calls += 1
        return ParsedInput(users=100_000, read_write_ratio=90, app_name="Test App")


def test_rate_limit_returns_429(monkeypatch):
    monkeypatch.setattr("app.main.get_provider", lambda: None)
    monkeypatch.setattr(main.ai_limiter, "limit", 2)
    body = {"text": "500k users, mostly reads"}
    assert client.post("/parse", json=body).status_code == 200
    assert client.post("/parse", json=body).status_code == 200
    r = client.post("/parse", json=body)
    assert r.status_code == 429
    assert "retry-after" in r.headers


def test_identical_ai_requests_hit_the_cache(monkeypatch):
    provider = CountingProvider()
    monkeypatch.setattr("app.main.get_provider", lambda: provider)
    body = {"text": "a food app with 100k users"}
    first = client.post("/parse", json=body).json()
    second = client.post("/parse", json=body).json()
    assert first["source"] == "ai"
    assert first == second
    assert provider.calls == 1


def test_daily_budget_blocks_ai_calls(monkeypatch):
    provider = CountingProvider()
    monkeypatch.setattr("app.main.get_provider", lambda: provider)
    monkeypatch.setattr(main.ai_budget, "limit", 0)
    r = client.post("/parse", json={"text": "500k users"})
    assert r.status_code == 200
    assert r.json()["source"] == "rules"
    assert provider.calls == 0


def test_cors_allows_the_frontend_origin():
    r = client.options(
        "/plan",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert r.status_code == 200
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_absurd_input_is_rejected():
    body = {"users": 10**12, "peak_rps": 1000, "read_write_ratio": 80, "storage_gb": 10}
    assert client.post("/plan", json=body).status_code == 422


def test_cache_entries_expire():
    cache = TTLCache(ttl=-1)
    cache.set("k", "value")
    assert cache.get("k") is None


def test_cache_drops_oldest_when_full():
    cache = TTLCache(ttl=60, max_items=2)
    cache.set("a", 1)
    cache.set("b", 2)
    cache.set("c", 3)
    assert cache.get("a") is None
    assert cache.get("c") == 3