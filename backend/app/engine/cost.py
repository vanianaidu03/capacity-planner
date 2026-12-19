from app import assumptions as A
from app.schemas import Architecture, Cost, CostItem


class PricingNotConfigured(Exception):
    pass


def estimate_cost(
    arch: Architecture, storage_gb: float, pricing: dict | None = None
) -> Cost:
    pricing = A.PRICING if pricing is None else pricing

    lines = [
        (f"API servers (x{arch.api_servers})", "api_server", arch.api_servers),
        (f"Load balancer (x{arch.load_balancers})", "load_balancer", arch.load_balancers),
        (f"Database primary (x{arch.db_primaries})", "db_primary", arch.db_primaries),
        (f"Database replicas (x{arch.db_replicas})", "db_replica", arch.db_replicas),
        (f"Storage ({storage_gb:g} GB)", "storage_per_gb", storage_gb),
    ]
    if arch.cache:
        lines.append(("Cache (x1)", "cache", 1))
    if arch.queue:
        lines.append(("Queue (x1)", "queue", 1))

    missing = [key for _, key, _ in lines if pricing.get(key) is None]
    if missing:
        raise PricingNotConfigured(
            "Missing prices in assumptions.PRICING: " + ", ".join(missing)
        )

    items = [
        CostItem(name=label, monthly_usd=round(pricing[key] * qty, 2))
        for label, key, qty in lines
    ]
    total = round(sum(i.monthly_usd for i in items), 2)
    return Cost(items=items, total_monthly_usd=total)