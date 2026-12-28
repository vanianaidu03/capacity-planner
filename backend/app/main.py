import os

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.ai.parser import ParseOutcome, ParseRequest, parse_description
from app.ai.practice import (
    Feedback,
    GradeRequest,
    PracticeQuestion,
    PracticeRequest,
    grade_answer,
    public_questions,
)
from app.ai.provider import get_provider
from app.ai.review import ReviewOutcome, ReviewRequest, critique_design
from app.ai.summary import ExplainOutcome, explain_plan
from app.engine.cost import PricingNotConfigured
from app.engine.model_info import ModelInfo, build_model_info
from app.engine.planner import plan
from app.engine.reviewer import DesignReview, review_design
from app.engine.stress import StressPoint, StressRequest, run_stress
from app.hardening import DailyBudget, RateLimiter, TTLCache
from app.schemas import PlannerInput, PlannerOutput

# Settings (override with environment variables or backend/.env)
AI_RATE_PER_MINUTE = int(os.getenv("AI_RATE_PER_MINUTE", "10"))
PLAN_RATE_PER_MINUTE = int(os.getenv("PLAN_RATE_PER_MINUTE", "60"))
AI_DAILY_BUDGET = int(os.getenv("AI_DAILY_BUDGET", "300"))
CORS_ORIGINS = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",")
    if o.strip()
]

ai_limiter = RateLimiter(AI_RATE_PER_MINUTE)
plan_limiter = RateLimiter(PLAN_RATE_PER_MINUTE)
ai_budget = DailyBudget(AI_DAILY_BUDGET)
cache = TTLCache(ttl=3600, max_items=500)

app = FastAPI(title="System Architecture Capacity Planner")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


def ai_provider():
    """The AI provider, or None once the daily budget is used up."""
    return get_provider() if ai_budget.consume() else None


def cached(name: str, payload: dict, compute):
    """Reuse AI-written answers for identical requests. Fallback answers are not
    cached, so a later retry can still get a real AI answer."""
    key = cache.key(name, payload)
    hit = cache.get(key)
    if hit is not None:
        return hit
    result = compute()
    if result.source == "ai":
        cache.set(key, result)
    return result


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/model", response_model=ModelInfo, dependencies=[Depends(plan_limiter)])
def model():
    """Every assumption the engine uses, read live from assumptions.py."""
    return build_model_info()


@app.post("/plan", response_model=PlannerOutput, dependencies=[Depends(plan_limiter)])
def create_plan(inp: PlannerInput):
    try:
        return plan(inp)
    except PricingNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@app.post("/check", response_model=DesignReview, dependencies=[Depends(plan_limiter)])
def check(req: ReviewRequest):
    """The engine's review of a design: no AI, so it is cheap enough to run live."""
    try:
        return review_design(req.inputs, req.design)
    except PricingNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@app.post("/stress", response_model=list[StressPoint], dependencies=[Depends(plan_limiter)])
def stress(req: StressRequest):
    """One design reviewed at many traffic levels: no AI."""
    try:
        return run_stress(req)
    except PricingNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.post(
    "/practice/questions",
    response_model=list[PracticeQuestion],
    dependencies=[Depends(plan_limiter)],
)
def practice_questions(req: PracticeRequest):
    """Interview questions generated from the planner's own design: no AI."""
    try:
        return public_questions(req.inputs)
    except PricingNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@app.post("/practice/grade", response_model=Feedback, dependencies=[Depends(ai_limiter)])
def practice_grade(req: GradeRequest):
    """Mark a written answer. The AI judges the wording, the engine owns the key points."""
    try:
        return cached(
            "practice", req.model_dump(),
            lambda: grade_answer(req.inputs, req.question_id, req.answer, ai_provider()),
        )
    except PricingNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.post("/parse", response_model=ParseOutcome, dependencies=[Depends(ai_limiter)])
def parse(req: ParseRequest):
    try:
        return cached(
            "parse", req.model_dump(),
            lambda: parse_description(req.text, ai_provider()),
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.post("/explain", response_model=ExplainOutcome, dependencies=[Depends(ai_limiter)])
def explain(inp: PlannerInput):
    try:
        result = plan(inp)
    except PricingNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    return cached(
        "explain", inp.model_dump(),
        lambda: explain_plan(inp, result, ai_provider()),
    )


@app.post("/review", response_model=ReviewOutcome, dependencies=[Depends(ai_limiter)])
def review(req: ReviewRequest):
    try:
        return cached(
            "review", req.model_dump(),
            lambda: critique_design(req.inputs, req.design, ai_provider()),
        )
    except PricingNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc))