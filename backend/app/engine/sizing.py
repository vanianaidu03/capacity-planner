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


def needs_cache(read_pct: int, peak_rps: float) -> bool:
    """A cache needs read-heavy traffic AND enough read volume to be worth its cost."""
    reads, _ = split_traffic(peak_rps, read_pct)
    return read_pct >= A.CACHE_READ_RATIO_THRESHOLD and reads >= A.CACHE_MIN_READ_RPS


def needs_queue(read_pct: int, async_requested: bool, peak_rps: float) -> bool:
    """A queue is added for async work, or for heavy write volume."""
    _, writes = split_traffic(peak_rps, read_pct)
    heavy_writes = (
        (100 - read_pct) >= A.QUEUE_WRITE_RATIO_THRESHOLD and writes >= A.QUEUE_MIN_WRITE_RPS
    )
    return async_requested or heavy_writes


def size_db_replicas(db_read_qps: float) -> int:
    """Replicas needed to serve DB reads within the utilisation limit."""
    read_capacity = A.DB_MAX_READ_QPS * A.DB_UTILISATION_LIMIT
    needed = math.ceil(db_read_qps / read_capacity)
    return max(needed, A.DB_MIN_REPLICAS)


def size_architecture(inp: PlannerInput) -> tuple[Architecture, LoadEstimate]:
    reads, writes = split_traffic(inp.peak_rps, inp.read_write_ratio)

    cache = needs_cache(inp.read_write_ratio, inp.peak_rps)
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
        queue=needs_queue(inp.read_write_ratio, inp.needs_async_processing, inp.peak_rps),
    )
    load = LoadEstimate(
        db_read_qps=db_read_qps,
        db_write_qps=db_write_qps,
        cache_hit_rate=hit_rate,
        server_utilisation=inp.peak_rps / (servers * A.RPS_PER_SERVER),
    )
    return architecture, load