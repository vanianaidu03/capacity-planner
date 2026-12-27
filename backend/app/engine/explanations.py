from app import assumptions as A
from app.schemas import Architecture, LoadEstimate, PlannerInput


def explain(inp: PlannerInput, arch: Architecture, load: LoadEstimate) -> list[str]:
    notes = [
        f"{arch.api_servers} API servers: each handles about {A.RPS_PER_SERVER} RPS "
        f"and is planned at {A.MAX_SERVER_UTILISATION:.0%} utilisation for a "
        f"{inp.peak_rps} RPS peak (minimum {A.MIN_SERVERS} for redundancy)."
    ]

    if arch.cache:
        notes.append(
            f"Cache added because {inp.read_write_ratio}% of traffic is reads. At an "
            f"assumed {A.CACHE_HIT_RATE:.0%} hit rate it keeps most reads off the database."
        )
    elif inp.read_write_ratio >= A.CACHE_READ_RATIO_THRESHOLD:
        notes.append(
            f"No cache: reads are {inp.read_write_ratio}% of traffic but only about "
            f"{load.db_read_qps:.0f} per second, which one database handles easily."
        )
    else:
        notes.append(
            f"No cache: reads are {inp.read_write_ratio}%, below the "
            f"{A.CACHE_READ_RATIO_THRESHOLD}% threshold where caching pays off."
        )

    notes.append(
        f"{arch.db_replicas} read replica(s): about {load.db_read_qps:.0f} reads/s "
        "reach the database and replicas keep that within capacity and add redundancy."
    )

    if arch.queue:
        reason = (
            "async processing was requested"
            if inp.needs_async_processing
            else f"writes are {100 - inp.read_write_ratio}% of traffic"
        )
        notes.append(f"Queue added because {reason}; it absorbs bursts and decouples slow work.")

    return notes