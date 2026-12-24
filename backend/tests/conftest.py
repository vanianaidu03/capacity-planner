import pytest

from app import main


@pytest.fixture(autouse=True)
def clean_state():
    main.ai_limiter.reset()
    main.plan_limiter.reset()
    main.ai_budget.reset()
    main.cache.clear()
    yield