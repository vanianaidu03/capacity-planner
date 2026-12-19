from app import assumptions as A
from app.schemas import Architecture, LoadEstimate


def scalability_score(load: LoadEstimate, bottlenecks: list[str]) -> int:
    """100 minus penalties: unfixable bottlenecks and thin write headroom."""
    score = 100 - A.BOTTLENECK_PENALTY * len(bottlenecks)
    write_capacity = A.DB_MAX_WRITE_QPS * A.DB_UTILISATION_LIMIT
    if load.db_write_qps > A.WRITE_HEADROOM_WARN * write_capacity:
        score -= A.HEADROOM_PENALTY
    return max(0, score)


def availability_percent(arch: Architecture) -> float:
    """Series of: load balancer, server tier, database tier.
    A tier of n independent nodes is up if at least one node is up.
    Assumes independent failures; real outages are often correlated."""
    a = A.NODE_AVAILABILITY
    servers = 1 - (1 - a) ** arch.api_servers
    database = 1 - (1 - a) ** (arch.db_primaries + arch.db_replicas)
    return round(A.LB_AVAILABILITY * servers * database * 100, 3)