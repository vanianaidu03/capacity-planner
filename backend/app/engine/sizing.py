import math

from app import assumptions as A
from app.schemas import Architecture, LoadEstimate, PlannerInput


def split_traffic(peak_rps: float, read_pct: int) -> tuple[float, float]:
    """Split total RPS into read and write requests per second."""
    reads = peak_rps * read_pct / 100
    writes = peak_rps - reads
    return reads, writes


def size_api_servers(peak_rps: float) -> int:
    """Servers needed so each runs at or below the target utilisation."""
    usable_rps_per_server = A.RPS_PER_SERVER * A.MAX_SERVER_UTILISATION
    needed = math.ceil(peak_rps / usable_rps_per_server)
    return max(needed, A.MIN_SERVERS)


def needs_cache(read_pct: int) -> bool:
    return read_pct >= A.CACHE_READ_RATIO_THRESHOLD


def needs_queue(read_pct: int, async_requested: bool) -> bool:
    write_pct = 100 - read_pct
    return async_requested or write_pct >= A.QUEUE_WRITE_RATIO_THRESHOLD


def size_db_replicas(db_read_qps: float) -> int:
    """Replicas needed to serve DB reads within the utilisation limit."""
    read_capacity = A.DB_MAX_READ_QPS * A.DB_UTILISATION_LIMIT
    needed = math.ceil(db_read_qps / read_capacity)
    return max(needed, A.DB_MIN_REPLICAS)


def size_architecture(inp: PlannerInput) -> tuple[Architecture, LoadEstimate]:
    reads, writes = split_traffic(inp.peak_rps, inp.read_write_ratio)

    cache = needs_cache(inp.read_write_ratio)
    hit_rate = A.CACHE_HIT_RATE if cache else 0.0
    db_read_qps = reads * (1 - hit_rate)
    db_write_qps = writes

    servers = size_api_servers(inp.peak_rps)
    replicas = size_db_replicas(db_read_qps)

    architecture = Architecture(
        load_balancers=1,
        api_servers=servers,
        cache=cache,
        db_primaries=1,
        db_replicas=replicas,
        queue=needs_queue(inp.read_write_ratio, inp.needs_async_processing),
    )
    load = LoadEstimate(
        db_read_qps=db_read_qps,
        db_write_qps=db_write_qps,
        cache_hit_rate=hit_rate,
        server_utilisation=inp.peak_rps / (servers * A.RPS_PER_SERVER),
    )
    return architecture, load