from typing import Literal

from pydantic import BaseModel, Field

from app import assumptions as A
from app.engine.bottlenecks import detect_bottlenecks
from app.engine.cost import estimate_cost
from app.engine.planner import plan
from app.engine.scoring import availability_percent
from app.engine.sizing import needs_cache, needs_queue, split_traffic
from app.schemas import Architecture, Cost, LoadEstimate, PlannerInput


class Design(BaseModel):
    """The user's own architecture. One primary database is assumed."""

    load_balancers: int = Field(ge=0, le=5)
    api_servers: int = Field(ge=1, le=1000)
    cache: bool = False
    db_replicas: int = Field(ge=0, le=20)
    queue: bool = False


class Finding(BaseModel):
    severity: Literal["critical", "warning"]
    message: str


class DesignReview(BaseModel):
    architecture: Architecture
    load: LoadEstimate
    cost: Cost
    availability: float
    score: int
    findings: list[Finding]
    strengths: list[str]
    recommended: Architecture
    recommended_cost_usd: float
    changes: list[str]
    limits: list[str] = []


def _check(inp: PlannerInput, arch: Architecture, load: LoadEstimate):
    findings: list[Finding] = []
    strengths: list[str] = []

    def add(severity: str, message: str) -> None:
        findings.append(Finding(severity=severity, message=message))

    # API servers
    capacity_rps = arch.api_servers * A.RPS_PER_SERVER
    util = load.server_utilisation
    if util > 1:
        add("critical",
            f"API servers are overloaded: {arch.api_servers} server(s) handle about "
            f"{capacity_rps} RPS at full load, but traffic peaks at {inp.peak_rps} RPS.")
    elif util > A.MAX_SERVER_UTILISATION:
        add("warning",
            f"API servers run at {util:.0%} of capacity at peak, above the "
            f"{A.MAX_SERVER_UTILISATION:.0%} target, leaving little room for spikes "
            "or a failed server.")
    else:
        strengths.append(f"API servers have headroom, running at {util:.0%} of capacity at peak.")

    # Redundancy
    if arch.api_servers < A.MIN_SERVERS:
        add("critical", "There is only one API server, a single point of failure: "
                        "one crash takes the whole app down.")
    else:
        strengths.append("More than one API server, so a single failure does not stop the app.")

    if arch.load_balancers == 0:
        add("critical", "There is no load balancer: nothing spreads traffic across servers "
                        "or detects a failed one.")
    else:
        strengths.append("A load balancer spreads traffic and routes around failed servers.")

    if arch.db_replicas == 0:
        add("critical", "There is no database replica, so the database is a single point of failure.")
    else:
        strengths.append("A database replica adds read capacity and redundancy.")

    # Database reads
    read_capacity = A.DB_MAX_READ_QPS * A.DB_UTILISATION_LIMIT * max(arch.db_replicas, 1)
    if load.db_read_qps > read_capacity:
        add("critical",
            f"Database reads ({load.db_read_qps:.0f}/s) exceed the read capacity of the "
            f"current setup ({read_capacity:.0f}/s).")

    # Cache and queue
    if needs_cache(inp.read_write_ratio, inp.peak_rps):
        if arch.cache:
            strengths.append("A cache offloads the read-heavy traffic from the database.")
        else:
            add("warning", f"{inp.read_write_ratio}% of traffic is reads but there is no cache, "
                           "so every read hits the database.")
    if needs_queue(inp.read_write_ratio, inp.needs_async_processing, inp.peak_rps):
        if arch.queue:
            strengths.append("A queue absorbs write bursts and background work.")
        else:
            add("warning", "Writes or background work are significant but there is no queue, "
                           "so bursts hit the database and the request path directly.")

    # Limits that adding servers or replicas cannot fix
    for message in detect_bottlenecks(inp, arch, load):
        add("critical", message)

    return findings, strengths


def _changes(current: Architecture, rec: Architecture) -> list[str]:
    changes: list[str] = []
    counts = [("Load balancers", current.load_balancers, rec.load_balancers),
              ("API servers", current.api_servers, rec.api_servers),
              ("Database replicas", current.db_replicas, rec.db_replicas)]
    for name, have, want in counts:
        if have < want:
            changes.append(f"{name}: raise from {have} to {want}.")
        elif have > want:
            changes.append(f"{name}: could be reduced from {have} to {want} to save cost.")
    if rec.cache and not current.cache:
        changes.append("Add a cache.")
    if rec.queue and not current.queue:
        changes.append("Add a queue.")
    return changes


def review_design(inp: PlannerInput, design: Design, pricing: dict | None = None) -> DesignReview:
    arch = Architecture(
        load_balancers=design.load_balancers,
        api_servers=design.api_servers,
        cache=design.cache,
        db_primaries=1,
        db_replicas=design.db_replicas,
        queue=design.queue,
    )
    reads, writes = split_traffic(inp.peak_rps, inp.read_write_ratio)
    hit_rate = A.CACHE_HIT_RATE if arch.cache else 0.0
    load = LoadEstimate(
        db_read_qps=reads * (1 - hit_rate),
        db_write_qps=writes,
        cache_hit_rate=hit_rate,
        server_utilisation=inp.peak_rps / (arch.api_servers * A.RPS_PER_SERVER),
    )

    findings, strengths = _check(inp, arch, load)
    critical = sum(f.severity == "critical" for f in findings)
    warnings = len(findings) - critical
    score = max(0, 100 - A.REVIEW_CRITICAL_PENALTY * critical
                - A.REVIEW_WARNING_PENALTY * warnings)

    recommended = plan(inp, pricing)
    return DesignReview(
        architecture=arch,
        load=load,
        cost=estimate_cost(arch, inp.storage_gb, pricing),
        availability=availability_percent(arch),
        score=score,
        findings=findings,
        strengths=strengths,
        recommended=recommended.architecture,
        recommended_cost_usd=recommended.cost.total_monthly_usd,
                changes=_changes(arch, recommended.architecture),
        limits=detect_bottlenecks(inp, arch, load),
    )