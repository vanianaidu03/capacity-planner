import json
import os
import time
from typing import TypeVar

from dotenv import load_dotenv
from pydantic import BaseModel

load_dotenv()

T = TypeVar("T", bound=BaseModel)

DEFAULT_MODEL = "gemini-3.6-flash"   # used only if GEMINI_MODEL is not set in .env


class AIUnavailable(Exception):
    """No AI result could be produced: no key, quota used up, or bad output."""


class GeminiProvider:
    def __init__(self, api_key: str, models: list[str]):
        from google import genai

        self._client = genai.Client(api_key=api_key)
        self._models = models

    def generate_json(self, system: str, prompt: str, schema: type[T]) -> T:
        full_prompt = (
            f"{system}\n\n"
            "Reply with ONLY valid JSON matching this JSON schema:\n"
            f"{json.dumps(schema.model_json_schema())}\n\n"
            f"{prompt}"
        )
        errors: list[str] = []
        for model in self._models:          # try each model in order
            for attempt in range(2):        # two tries per model
                try:
                    response = self._client.models.generate_content(
                        model=model,
                        contents=full_prompt,
                        config={"response_mime_type": "application/json"},
                    )
                    return schema.model_validate_json(response.text)
                except Exception as exc:
                    errors.append(f"{model}: {exc}")
                    if attempt == 0:
                        time.sleep(1.5)
        raise AIUnavailable(" | ".join(errors)[:600])


def get_provider() -> GeminiProvider | None:
    """Return a provider if a key is configured, else None (use fallbacks)."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        return None
    raw = os.getenv("GEMINI_MODEL", DEFAULT_MODEL)
    models = [m.strip() for m in raw.split(",") if m.strip()]
    return GeminiProvider(api_key, models or [DEFAULT_MODEL])