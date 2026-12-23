from fastapi import FastAPI, HTTPException

from app.ai.parser import ParseOutcome, ParseRequest, parse_description
from app.ai.provider import get_provider
from app.ai.review import ReviewOutcome, ReviewRequest, critique_design
from app.ai.summary import ExplainOutcome, explain_plan
from app.engine.cost import PricingNotConfigured
from app.engine.planner import plan
from app.schemas import PlannerInput, PlannerOutput

app = FastAPI(title="System Architecture Capacity Planner")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/plan", response_model=PlannerOutput)
def create_plan(inp: PlannerInput):
    try:
        return plan(inp)
    except PricingNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc))


@app.post("/parse", response_model=ParseOutcome)
def parse(req: ParseRequest):
    try:
        return parse_description(req.text, get_provider())
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.post("/explain", response_model=ExplainOutcome)
def explain(inp: PlannerInput):
    try:
        result = plan(inp)
    except PricingNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc))
    return explain_plan(inp, result, get_provider())


@app.post("/review", response_model=ReviewOutcome)
def review(req: ReviewRequest):
    try:
        return critique_design(req.inputs, req.design, get_provider())
    except PricingNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc))