from pydantic import BaseModel

from app import assumptions as A


class Param(BaseModel):
    name: str
    value: str
    why: str


class Section(BaseModel):
    id: str
    title: str
    intro: str
    formulas: list[str]
    params: list[Param]


class PriceRow(BaseModel):
    component: str
    reference: str
    monthly_usd: float
    unit: str
    source: str


class ModelInfo(BaseModel):
    sections: list[Section]
    prices: list[PriceRow]
    region: str
    as_of: str
    not_included: list[str]
    limitations: list[str]


def _pct(x: float) -> str:
    return f"{x:.0%}"


def _avail(x: float) -> str:
    return f"{round(x * 100, 3):g}%"


_PRICE_ROWS = [
    ("api_server", "API server", "EC2 t3.medium, 2 vCPU and 4 GB", True,
     "https://aws.amazon.com/ec2/pricing/on-demand/"),
    ("load_balancer", "Load balancer", "Application Load Balancer, base hourly charge", True,
     "https://aws.amazon.com/elasticloadbalancing/pricing/"),
    ("db_primary", "Database primary", "RDS PostgreSQL db.t3.medium, Single-AZ", True,
     "https://aws.amazon.com/rds/postgresql/pricing/"),
    ("db_replica", "Database replica", "RDS PostgreSQL db.t3.medium, same class as the primary", True,
     "https://aws.amazon.com/rds/postgresql/pricing/"),
    ("cache", "Cache", "ElastiCache cache.t3.medium (Valkey)", True,
     "https://aws.amazon.com/elasticache/pricing/"),
    ("queue", "Queue", "Amazon MQ for RabbitMQ mq.m5.large, single instance", True,
     "https://aws.amazon.com/amazon-mq/pricing/"),
    ("storage_per_gb", "Storage", "EBS gp3, charged per GB-month", False,
     "https://aws.amazon.com/ebs/pricing/"),
]

_NOT_INCLUDED = [
    "Data transfer",
    "Backups and snapshots",
    "Load balancer usage charges (capacity units)",
    "Public IPv4 address charges",
    "Monitoring and logging",
    "Reserved, savings plan or spot discounts",
    "Taxes",
]

_LIMITATIONS = [
    "Every request is assumed to cause one database query.",
    "A single cache hit rate is used for all traffic.",
    "One primary database takes every write. Sharding, multi-region designs and autoscaling are not modelled.",
    "Availability assumes independent failures. Real outages are often correlated, for example a shared zone or a bad release.",
    "Database storage is priced at the plain EBS gp3 rate, which is an approximation.",
    "The queue price models a managed broker. Usage-based services can be much cheaper.",
    "Scores are heuristics for comparing designs, not measurements.",
    "Every capacity figure is an estimate. Measure your own application before relying on it.",
]


def build_model_info() -> ModelInfo:
    """Everything here is read from assumptions.py at call time, so this page cannot
    drift from the numbers the engine actually uses."""
    write_limit = round(A.DB_MAX_WRITE_QPS * A.DB_UTILISATION_LIMIT)

    sections = [
        Section(
            id="servers",
            title="API servers",
            intro=(
                "Each server is assumed to handle a fixed number of requests per second. The "
                "planner adds servers until none is busier than the target, and never plans "
                "fewer than two."
            ),
            formulas=[
                f"servers = max( ceil( peak requests per second / ({A.RPS_PER_SERVER} × "
                f"{_pct(A.MAX_SERVER_UTILISATION)}) ), {A.MIN_SERVERS} )"
            ],
            params=[
                Param(
                    name="Requests per server",
                    value=f"{A.RPS_PER_SERVER} per second",
                    why=(
                        "A rough figure for a lightweight API on a 2 vCPU, 4 GB machine with "
                        "simple queries. It is not a benchmark. Real code varies a lot, so "
                        "measure your own."
                    ),
                ),
                Param(
                    name="Target utilisation",
                    value=_pct(A.MAX_SERVER_UTILISATION),
                    why="Leaves room for traffic spikes and for losing a server without overloading the rest.",
                ),
                Param(
                    name="Minimum servers",
                    value=str(A.MIN_SERVERS),
                    why="One server is a single point of failure, so two is the floor.",
                ),
            ],
        ),
        Section(
            id="database",
            title="Database",
            intro=(
                "Reads can be spread across replicas, but every write goes to the single "
                "primary. That is why adding replicas never fixes a write bottleneck."
            ),
            formulas=[
                "database reads = read requests per second × (1 − cache hit rate)",
                f"replicas = max( ceil( database reads / ({A.DB_MAX_READ_QPS:,} × "
                f"{_pct(A.DB_UTILISATION_LIMIT)}) ), {A.DB_MIN_REPLICAS} )",
                f"write limit of one primary = {A.DB_MAX_WRITE_QPS:,} × "
                f"{_pct(A.DB_UTILISATION_LIMIT)} = {write_limit:,} writes per second",
            ],
            params=[
                Param(
                    name="Read ceiling",
                    value=f"{A.DB_MAX_READ_QPS:,} per second",
                    why="A rough ceiling for one mid-size PostgreSQL node with indexed queries.",
                ),
                Param(
                    name="Write ceiling",
                    value=f"{A.DB_MAX_WRITE_QPS:,} per second",
                    why="Writes cost more than reads because of logging, indexes and locking.",
                ),
                Param(
                    name="Utilisation limit",
                    value=_pct(A.DB_UTILISATION_LIMIT),
                    why="Running a database near its ceiling leaves no room for spikes.",
                ),
                Param(
                    name="Minimum replicas",
                    value=str(A.DB_MIN_REPLICAS),
                    why="At least one copy, so the database is not a single point of failure.",
                ),
                Param(
                    name="Comfortable size of one node",
                    value=f"{A.DB_SINGLE_NODE_STORAGE_GB:,} GB",
                    why="Beyond this, one node gets hard to manage, so the planner warns about it.",
                ),
            ],
        ),
        Section(
            id="cache-queue",
            title="Cache and queue",
            intro=(
                "A cache or a queue costs money and adds moving parts, so each is only "
                "recommended when the traffic is large enough to need it."
            ),
            formulas=[
                f"cache if reads ≥ {A.CACHE_READ_RATIO_THRESHOLD}% of traffic AND at least "
                f"{A.CACHE_MIN_READ_RPS} read requests per second",
                f"queue if async work is requested, OR writes ≥ {A.QUEUE_WRITE_RATIO_THRESHOLD}% "
                f"of traffic AND at least {A.QUEUE_MIN_WRITE_RPS} write requests per second",
            ],
            params=[
                Param(
                    name="Cache hit rate",
                    value=_pct(A.CACHE_HIT_RATE),
                    why="A common target for a cache in front of a database. Yours depends on how repetitive your reads are.",
                ),
                Param(
                    name="Read share for a cache",
                    value=f"{A.CACHE_READ_RATIO_THRESHOLD}% or more",
                    why="Caching helps most when traffic is read-heavy.",
                ),
                Param(
                    name="Minimum reads for a cache",
                    value=f"{A.CACHE_MIN_READ_RPS} per second",
                    why="Below this, one database copes without help and a cache would cost more than it saves.",
                ),
                Param(
                    name="Write share for a queue",
                    value=f"{A.QUEUE_WRITE_RATIO_THRESHOLD}% or more",
                    why="Write-heavy traffic benefits from buffering.",
                ),
                Param(
                    name="Minimum writes for a queue",
                    value=f"{A.QUEUE_MIN_WRITE_RPS} per second",
                    why="Below this, writes can go straight to the database.",
                ),
            ],
        ),
        Section(
            id="availability",
            title="Availability",
            intro=(
                "The load balancer, the server tier and the database tier are in series: if any "
                "one is down, the app is down. Within a tier, the app survives as long as one "
                "node is up."
            ),
            formulas=[
                "tier availability = 1 − (1 − node availability) ^ number of nodes",
                "availability = load balancer × server tier × database tier",
            ],
            params=[
                Param(
                    name="One server or database node",
                    value=_avail(A.NODE_AVAILABILITY),
                    why="An assumed figure for a single cloud machine.",
                ),
                Param(
                    name="Managed load balancer",
                    value=_avail(A.LB_AVAILABILITY),
                    why="An assumed figure for a managed, multi-zone load balancer.",
                ),
            ],
        ),
        Section(
            id="scores",
            title="Scores",
            intro=(
                "Both scores start at 100 and lose points for problems. The weights are "
                "judgement calls chosen to rank designs sensibly. They are not measurements."
            ),
            formulas=[
                f"planner score = 100 − {A.BOTTLENECK_PENALTY} per limit that scaling cannot fix "
                f"− {A.HEADROOM_PENALTY} if write load is above {_pct(A.WRITE_HEADROOM_WARN)} of "
                "the database write limit (never below 0)",
                f"design review score = 100 − {A.REVIEW_CRITICAL_PENALTY} per critical finding "
                f"− {A.REVIEW_WARNING_PENALTY} per warning (never below 0)",
            ],
            params=[
                Param(
                    name="Penalty per unfixable limit",
                    value=f"{A.BOTTLENECK_PENALTY} points",
                    why="Limits like a write ceiling cannot be fixed by adding machines, so they cost the most.",
                ),
                Param(
                    name="Penalty for thin write headroom",
                    value=f"{A.HEADROOM_PENALTY} points",
                    why="A warning that the database is getting close to its write limit.",
                ),
                Param(
                    name="Review: critical finding",
                    value=f"{A.REVIEW_CRITICAL_PENALTY} points",
                    why="Overloaded servers, no redundancy and similar problems that cause outages.",
                ),
                Param(
                    name="Review: warning",
                    value=f"{A.REVIEW_WARNING_PENALTY} points",
                    why="Missing optimisations such as a cache or a queue.",
                ),
            ],
        ),
        Section(
            id="defaults",
            title="When your description leaves something out",
            intro=(
                "The plain-English box fills in missing numbers with these assumptions and "
                "tells you what it assumed."
            ),
            formulas=[
                f"requests per second = users × {_pct(A.DAILY_ACTIVE_RATIO)} active daily × "
                f"{A.REQUESTS_PER_ACTIVE_USER_PER_DAY} requests each × {A.PEAK_FACTOR} "
                "(peak factor) / 86,400 seconds"
            ],
            params=[
                Param(
                    name="Share of users active per day",
                    value=_pct(A.DAILY_ACTIVE_RATIO),
                    why="A typical figure for consumer apps, and it varies widely.",
                ),
                Param(
                    name="Requests per active user per day",
                    value=str(A.REQUESTS_PER_ACTIVE_USER_PER_DAY),
                    why="A rough average for an app used through a few screens a day.",
                ),
                Param(
                    name="Peak factor",
                    value=f"{A.PEAK_FACTOR}×",
                    why="Traffic at the busiest moment compared with the daily average.",
                ),
                Param(
                    name="Default read share",
                    value=f"{A.DEFAULT_READ_RATIO}%",
                    why="Most apps read far more than they write.",
                ),
                Param(
                    name="Default storage",
                    value=f"{A.DEFAULT_STORAGE_GB} GB",
                    why="A small starting dataset.",
                ),
            ],
        ),
    ]

    prices = []
    for key, component, reference, hourly, source in _PRICE_ROWS:
        price = A.PRICING.get(key)
        if price is None:
            continue
        if hourly:
            reference = f"{reference}, about ${price / 730:.4f} per hour × 730 hours"
        prices.append(
            PriceRow(
                component=component,
                reference=reference,
                monthly_usd=float(price),
                unit="per month" if hourly else "per GB per month",
                source=source,
            )
        )

    return ModelInfo(
        sections=sections,
        prices=prices,
        region=A.PRICING_REGION,
        as_of=A.PRICING_AS_OF,
        not_included=_NOT_INCLUDED,
        limitations=_LIMITATIONS,
    )