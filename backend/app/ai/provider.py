import json
import os
from typing import TypeVar

from dotenv import load_dotenv
from pydantic import BaseModel

load_dotenv()

T = TypeVar("T", bound=BaseModel)

DEFAULT_MODEL = "gemini-3.6-flash"   # override with GEMINI_MODEL in .env


class AIUnavailable(Exception):
    """No AI result could be produced: no key, quota used up, or bad output."""


class GeminiProvider:
    def __init__(self, api_key: str, model: str):
        from google import genai

        self._client = genai.Client(api_key=api_key)
        self._model = model

    def generate_json(self, system: str, prompt: str, schema: type[T]) -> T:
        full_prompt = (
            f"{system}\n\n"
            "Reply with ONLY valid JSON matching this JSON schema:\n"
            f"{json.dumps(schema.model_json_schema())}\n\n"
            f"{prompt}"
        )
        last_error: Exception | None = None
        for _ in range(2):  # one retry if the output is malformed
            try:
                response = self._client.models.generate_content(
                    model=self._model,
                    contents=full_prompt,
                    config={"response_mime_type": "application/json"},
                )
                return schema.model_validate_json(response.text)
            except Exception as exc:
                last_error = exc
        raise AIUnavailable(str(last_error)) from last_error


def get_provider() -> GeminiProvider | None:
    """Return a provider if a key is configured, else None (use fallbacks)."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        return None
    return GeminiProvider(api_key, os.getenv("GEMINI_MODEL", DEFAULT_MODEL))