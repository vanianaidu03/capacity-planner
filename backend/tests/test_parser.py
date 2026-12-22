import pytest
from fastapi.testclient import TestClient

from app.ai.parser import ParsedInput, parse_description
from app.ai.provider import AIUnavailable
from app.main import app


class FakeProvider:
    def __init__(self, result=None, error=None):
        self.result, self.error = result, error

    def generate_json(self, system, prompt, schema):
        if self.error:
            raise self.error
        return self.result


def test_rules_estimate_missing_values():
    out = parse_description("Food delivery app with 500k users, mostly reads, 2 TB storage")
    assert out.source == "rules"
    assert out.inputs.users == 500_000
    assert out.inputs.read_write_ratio == 90
    assert out.inputs.storage_gb == 2000
    assert out.inputs.peak_rps == 579          # estimated from the users rule
    assert any("Request rate not given" in note for note in out.assumed)


def test_rules_read_explicit_numbers():
    text = "1 million users, 5000 rps, 80/20 read write, 500 GB, uses background jobs"
    out = parse_description(text)
    assert out.inputs.users == 1_000_000
    assert out.inputs.peak_rps == 5000
    assert out.inputs.read_write_ratio == 80
    assert out.inputs.storage_gb == 500
    assert out.inputs.needs_async_processing is True
    assert out.assumed == []


def test_unparseable_text_raises():
    with pytest.raises(ValueError):
        parse_description("hello there")


def test_ai_result_is_used_when_available():
    provider = FakeProvider(result=ParsedInput(users=200_000, read_write_ratio=70))
    out = parse_description("anything", provider)
    assert out.source == "ai"
    assert out.inputs.users == 200_000
    assert out.inputs.read_write_ratio == 70
    assert out.inputs.peak_rps == 231


def test_ai_failure_falls_back_to_rules():
    provider = FakeProvider(error=AIUnavailable("overloaded"))
    out = parse_description("100k users", provider)
    assert out.source == "rules"
    assert out.inputs.users == 100_000


def test_empty_ai_result_falls_back_to_rules():
    out = parse_description("100k users", FakeProvider(result=ParsedInput()))
    assert out.source == "rules"


def test_ai_gaps_are_filled_by_rules():
    provider = FakeProvider(result=ParsedInput(users=500_000))
    out = parse_description("500k users, mostly reads", provider)
    assert out.source == "ai"
    assert out.inputs.read_write_ratio == 90


def test_parse_endpoint(monkeypatch):
    monkeypatch.setattr("app.main.get_provider", lambda: None)
    client = TestClient(app)
    r = client.post("/parse", json={"text": "500k users, mostly reads"})
    assert r.status_code == 200
    assert r.json()["source"] == "rules"
    assert r.json()["inputs"]["users"] == 500_000


def test_parse_endpoint_rejects_gibberish(monkeypatch):
    monkeypatch.setattr("app.main.get_provider", lambda: None)
    client = TestClient(app)
    assert client.post("/parse", json={"text": "hello there"}).status_code == 422