from pydantic import BaseModel

from app.ai.provider import get_provider


class Pong(BaseModel):
    message: str


provider = get_provider()
if provider is None:
    print("No GEMINI_API_KEY found in backend/.env")
else:
    print(provider.generate_json("You are a connectivity test.", "Say hello.", Pong))