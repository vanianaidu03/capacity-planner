import math

from pydantic import BaseModel

from app import assumptions as A
from app.engine.planner import plan
from app.engine.reviewer import Design, review_design
from app.schemas import Architecture, LoadEstimate, PlannerInput

GROWTH = 10
MAX_SERVERS = 1000   # the largest design the reviewer accepts


class KeyPoint(BaseModel):
    text: str
    keywords: list[str]    # used only by the keyword fallback


class Question(BaseModel):
    id: str
    topic: str
    prompt: str
    model_answer: str
    points: list[KeyPoint]


def _design(arch: Architecture) -> Design:
    return Design(
        load_balancers=arch.load_balancers,
        api_servers=arch.api_servers,
        cache=arch.cache,
        db_replicas=arch.db_replicas,
        queue=arch.queue,
    )


def _servers(inp: PlannerInput, arch: Architecture) -> Question:
    per, util = A.RPS_PER_SERVER, A.MAX_SERVER_UTILISATION
    needed = math.ceil(inp.peak_rps / (per * util))
    calc = f"{inp.peak_rps:,} / ({per} × {util:.0%}) = {needed}"
    if needed < A.MIN_SERVERS:
        answer = (
            f"Traffic alone needs only {needed} server(s): each server is assumed to handle "
            f"about {per} requests per second and is planned at {util:.0%} utilisation, so "
            f"{calc}. The planner never uses fewer than {A.MIN_SERVERS} servers, because a "
            "single server is a single point of failure."
        )
    else:
        answer = (
            f"Each server is assumed to handle about {per} requests per second, and servers "
            f"are planned at {util:.0%} utilisation so there is headroom for spikes and for "
            f"a failed server: {calc}. The planner also never uses fewer than "
            f"{A.MIN_SERVERS} servers, so one failure cannot take the app down."
        )
    return Question(
        id="servers",
        topic="API servers",
        prompt=(
            f"Your design has {arch.api_servers} API servers for {inp.peak_rps:,} requests "
            "per second. How was that number worked out, and why not fewer?"
        ),
        model_answer=answer,
        points=[
            KeyPoint(
                text=f"Each server is assumed to handle about {per} requests per second",
                keywords=[str(per), "per server", "each server", "per second", "capacity"],
            ),
            KeyPoint(
                text=f"Servers are planned at {util:.0%} utilisation, leaving headroom for spikes or a failed server",
                keywords=[str(round(util * 100)), "headroom", "utilisation", "utilization", "spike", "buffer", "margin"],
            ),
            KeyPoint(
                text=f"At least {A.MIN_SERVERS} servers, so one failure does not take the app down",
                keywords=["single point", "redundan", "at least two", "two servers", "failure", "fails", "failover"],
            ),
        ],
    )


def _replica(arch: Architecture, load: LoadEstimate) -> Question:
    return Question(
        id="replica",
        topic="Database replicas",
        prompt=f"The design has {arch.db_replicas} database replica(s) as well as the primary. Why?",
        model_answer=(
            f"Reads can be spread across replicas: about {load.db_read_qps:,.0f} reads per "
            "second reach the database here. A replica is also a live copy of the data that "
            "can take over if the primary fails, so the database is not a single point of "
            f"failure. Replicas do not help with writes: all {load.db_write_qps:,.0f} writes "
            "per second still go to the single primary."
        ),
        points=[
            KeyPoint(
                text="Replicas serve read traffic, which takes load off the primary",
                keywords=["reads", "read traffic", "read load", "read queries", "read requests", "read capacity"],
            ),
            KeyPoint(
                text="A replica is a live copy that can take over if the primary fails",
                keywords=["take over", "failover", "fail over", "promote", "backup", "redundan", "single point", "copy", "fails"],
            ),
            KeyPoint(
                text="Replicas do not help with writes: every write still goes to the primary",
                keywords=["writes", "write traffic", "write load", "write requests", "write capacity", "write limit"],
            ),
        ],
    )


def _cache(inp: PlannerInput, arch: Architecture, load: LoadEstimate) -> Question | None:
    reads = inp.peak_rps * inp.read_write_ratio / 100
    if arch.cache:
        return Question(
            id="cache",
            topic="Cache",
            prompt="The design includes a cache. When does a cache pay off, and what does it do to the database load here?",
            model_answer=(
                f"{inp.read_write_ratio}% of traffic is reads, about {reads:,.0f} per second. "
                f"With an assumed {A.CACHE_HIT_RATE:.0%} hit rate, only about "
                f"{load.db_read_qps:,.0f} per second reach the database instead. The trade-off "
                "is an extra component to pay for and run, and cached data can go stale, so "
                "you need a plan for invalidating it."
            ),
            points=[
                KeyPoint(
                    text="Reads dominate the traffic, which is when a cache pays off",
                    keywords=["reads", "read-heavy", "read heavy", "more reads", "mostly read"],
                ),
                KeyPoint(
                    text=f"At an assumed {A.CACHE_HIT_RATE:.0%} hit rate, most reads are answered without touching the database",
                    keywords=["hit rate", "hit ratio", "offload", "off the database", "fewer queries", "reduce", "without hitting", "without touching", "database load"],
                ),
                KeyPoint(
                    text="The trade-off is extra cost and cached data going stale",
                    keywords=["stale", "invalidat", "consisten", "cost", "complexity", "expens"],
                ),
            ],
        )
    if inp.read_write_ratio >= A.CACHE_READ_RATIO_THRESHOLD:
        capacity = A.DB_MAX_READ_QPS * A.DB_UTILISATION_LIMIT
        return Question(
            id="no-cache",
            topic="Cache",
            prompt=f"Reads are {inp.read_write_ratio}% of your traffic, yet the design has no cache. Why?",
            model_answer=(
                f"Only about {load.db_read_qps:,.0f} reads per second reach the database, which "
                f"one database handles easily (about {capacity:,.0f} per second at the "
                "utilisation limit). A cache would add cost and complexity for very little "
                f"benefit. It becomes worthwhile at around {A.CACHE_MIN_READ_RPS} read "
                "requests per second."
            ),
            points=[
                KeyPoint(
                    text="Only a small number of reads reach the database, which one database handles easily",
                    keywords=["low", "small", "volume", "easily", "handle", "enough", "not many", "few"],
                ),
                KeyPoint(
                    text="A cache would add cost and complexity for little benefit",
                    keywords=["cost", "complexity", "overhead", "not worth", "unnecessary", "extra"],
                ),
                KeyPoint(
                    text=f"It becomes worthwhile when reads reach around {A.CACHE_MIN_READ_RPS} per second",
                    keywords=[str(A.CACHE_MIN_READ_RPS), "traffic grows", "grows", "later", "threshold", "higher traffic", "more traffic"],
                ),
            ],
        )
    return None


def _queue(inp: PlannerInput, load: LoadEstimate) -> Question:
    if inp.needs_async_processing:
        reason = "background or asynchronous work was requested"
    else:
        reason = f"writes are {100 - inp.read_write_ratio}% of traffic, about {load.db_write_qps:,.0f} per second"
    return Question(
        id="queue",
        topic="Queue",
        prompt="Why is there a queue in this design?",
        model_answer=(
            f"The queue is here because {reason}. It absorbs bursts so the servers and "
            "database are not flooded, and it moves slow work (such as emails or payment "
            "confirmations) out of the request, so users do not wait for it. The cost is an "
            "extra component to run, and work done through a queue finishes later, not instantly."
        ),
        points=[
            KeyPoint(
                text="A queue absorbs bursts so the servers and database are not flooded",
                keywords=["burst", "spike", "absorb", "buffer", "flood", "smooth", "peaks"],
            ),
            KeyPoint(
                text="It moves slow work out of the request, so users do not wait for it",
                keywords=["background", "async", "decouple", "slow", "in the request", "not wait", "email", "worker"],
            ),
            KeyPoint(
                text="The trade-off is another component to run, and work finishes later",
                keywords=["delay", "latency", "complexity", "cost", "overhead", "eventual", "later", "operat"],
            ),
        ],
    )


def _primary_fails(arch: Architecture) -> Question:
    return Question(
        id="primary-fail",
        topic="Failure",
        prompt="What happens to your application if the primary database fails?",
        model_answer=(
            f"Reads can continue from the {arch.db_replicas} replica(s), but writes stop until "
            "a replica is promoted to primary. That failover takes time (often seconds to "
            "minutes), and the most recent writes may be lost if the replica was behind. The "
            "planner's availability figure assumes at least one database node stays up and "
            "ignores the failover gap."
        ),
        points=[
            KeyPoint(
                text="Writes stop until a replica is promoted to primary",
                keywords=["promot", "failover", "fail over", "writes stop", "no writes", "read-only", "read only", "cannot write", "can't write"],
            ),
            KeyPoint(
                text="Reads can continue from the replicas",
                keywords=["reads continue", "reads still", "read from the replica", "replicas still", "serve reads", "reads keep", "reads can", "continue to read"],
            ),
            KeyPoint(
                text="Failover takes time, and the latest writes can be lost",
                keywords=["lose", "lost", "data loss", "lag", "downtime", "seconds", "minutes", "takes time", "outage"],
            ),
        ],
    )


def _growth(inp: PlannerInput, arch: Architecture, pricing: dict | None) -> list[Question]:
    rps = inp.peak_rps * GROWTH
    if rps > 1_000_000 or arch.api_servers > MAX_SERVERS:
        return []
    review = review_design(inp.model_copy(update={"peak_rps": rps}), _design(arch), pricing)
    critical = [f.message for f in review.findings if f.severity == "critical"]

    points: list[KeyPoint] = []
    for message in critical:
        if message.startswith("API servers are overloaded"):
            points.append(KeyPoint(
                text=f"The API servers are overloaded: {arch.api_servers} servers cannot carry {rps:,} requests per second",
                keywords=["api server", "servers", "overload", "cpu", "compute", "application tier", "app tier"],
            ))
        elif message.startswith("Database reads"):
            points.append(KeyPoint(
                text="Database reads exceed what the database and its replicas can serve",
                keywords=["database read", "reads exceed", "read capacity", "read load", "replicas", "read replica", "cache"],
            ))
        elif message.startswith("Database writes"):
            points.append(KeyPoint(
                text="Database writes exceed what a single primary can handle",
                keywords=["write", "primary", "single database", "write limit", "write capacity"],
            ))
        elif message.startswith("Storage"):
            points.append(KeyPoint(
                text="The stored data outgrows one database node",
                keywords=["storage", "disk", "data size", "outgrow", "partition", "archiv"],
            ))
    if not points:
        return []

    questions = [
        Question(
            id="growth",
            topic="Growth",
            prompt=f"Traffic grows {GROWTH}× to {rps:,} requests per second and you change nothing. What breaks first?",
            model_answer=f"With no changes, the design fails at {rps:,} requests per second: " + " ".join(critical),
            points=points,
        )
    ]

    writes = next((m for m in critical if m.startswith("Database writes")), None)
    if writes:
        limit = A.DB_MAX_WRITE_QPS * A.DB_UTILISATION_LIMIT
        questions.append(
            Question(
                id="write-limit",
                topic="Growth",
                prompt=(
                    f"At {GROWTH}× traffic your database writes reach about {review.load.db_write_qps:,.0f} "
                    f"per second, above the {limit:,.0f} one primary can take. More replicas will not "
                    "help. What would you do?"
                ),
                model_answer=(
                    "Spread the writes across more than one primary by sharding or partitioning "
                    "the data, so no single database takes them all. You can also cut write volume "
                    "by batching or aggregating writes, or by moving the heaviest write paths to a "
                    "store built for them. A queue only smooths short bursts. It cannot fix a "
                    "sustained rate above the limit, and neither read replicas nor a cache reduce "
                    "the number of writes."
                ),
                points=[
                    KeyPoint(
                        text="Split the data across several primaries (sharding or partitioning)",
                        keywords=["shard", "partition", "split", "multiple primaries", "several primaries", "distribute the writes", "horizontal"],
                    ),
                    KeyPoint(
                        text="Reduce write volume by batching writes or moving heavy write paths to a store built for them",
                        keywords=["batch", "aggregate", "bulk", "nosql", "write-optimi", "append-only", "different database", "separate store", "stream", "cassandra", "dynamo"],
                    ),
                    KeyPoint(
                        text="A queue only smooths short bursts, and replicas and caches do not reduce writes",
                        keywords=["queue", "burst", "buffer", "smooth", "replicas do not", "replicas don't", "cache does not", "does not help", "doesn't help", "not help"],
                    ),
                ],
            )
        )
    return questions


def build_questions(inp: PlannerInput, pricing: dict | None = None) -> list[Question]:
    result = plan(inp, pricing)
    arch, load = result.architecture, result.load

    questions = [_servers(inp, arch), _replica(arch, load)]
    cache_question = _cache(inp, arch, load)
    if cache_question:
        questions.append(cache_question)
    if arch.queue:
        questions.append(_queue(inp, load))
    questions.append(_primary_fails(arch))
    questions.extend(_growth(inp, arch, pricing))
    return questions