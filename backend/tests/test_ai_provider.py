from app.ai.provider import get_provider


def test_no_key_means_no_provider(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assert get_provider() is None