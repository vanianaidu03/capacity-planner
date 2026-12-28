from typing import Annotated

from pydantic import BaseModel, Field

from app.engine.planner import plan
from app.engine.reviewer import Design, DesignReview, review_design
from app.schemas import PlannerInput

MAX_SERVERS = 1000   # the largest design the reviewer accepts


class StressRequest(BaseModel):
    inputs: PlannerInput
    levels: list[Annotated[int, Field(ge=1, le=1_000_000)]] = Field(min_length=1, max_length=20)
    design: Design | None = None    # default: the design recommended for inputs.peak_rps


class StressPoint(BaseModel):
    rps: int
    review: DesignReview


def run_stress(req: StressRequest, pricing: dict | None = None) -> list[StressPoint]:
    """Hold one design fixed and review it at each traffic level."""
    design = req.design
    if design is None:
        base = plan(req.inputs, pricing).architecture
        if base.api_servers > MAX_SERVERS:
            raise ValueError(
                "The starting traffic needs more than 1,000 API servers, which is "
                "beyond what the stress test models. Try a lower starting traffic."
            )
        design = Design(
            load_balancers=base.load_balancers,
            api_servers=base.api_servers,
            cache=base.cache,
            db_replicas=base.db_replicas,
            queue=base.queue,
        )

    points = []
    for rps in sorted(set(req.levels)):
        at_level = req.inputs.model_copy(update={"peak_rps": rps})
        points.append(StressPoint(rps=rps, review=review_design(at_level, design, pricing)))
    return points