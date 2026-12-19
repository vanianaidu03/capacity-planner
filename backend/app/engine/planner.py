from app.engine.bottlenecks import detect_bottlenecks
from app.engine.cost import estimate_cost
from app.engine.explanations import explain
from app.engine.scoring import availability_percent, scalability_score
from app.engine.sizing import size_architecture
from app.schemas import PlannerInput, PlannerOutput, Scores


def plan(inp: PlannerInput, pricing: dict | None = None) -> PlannerOutput:
    arch, load = size_architecture(inp)
    bottlenecks = detect_bottlenecks(inp, arch, load)
    return PlannerOutput(
        architecture=arch,
        load=load,
        cost=estimate_cost(arch, inp.storage_gb, pricing),
        bottlenecks=bottlenecks,
        scores=Scores(
            scalability=scalability_score(load, bottlenecks),
            availability=availability_percent(arch),
        ),
        explanations=explain(inp, arch, load),
    )