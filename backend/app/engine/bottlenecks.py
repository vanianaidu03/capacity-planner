from app import assumptions as A
from app.schemas import Architecture, LoadEstimate, PlannerInput


def detect_bottlenecks(
    inp: PlannerInput, arch: Architecture, load: LoadEstimate
) -> list[str]:
    """Return human-readable warnings for limits that adding servers can't fix."""
    warnings: list[str] = []

    write_capacity = A.DB_MAX_WRITE_QPS * A.DB_UTILISATION_LIMIT
    if load.db_write_qps > write_capacity:
        msg = (
            f"Database writes ({load.db_write_qps:.0f}/s) exceed what a single "
            f"primary can handle ({write_capacity:.0f}/s). Read replicas do not "
            "help with writes; consider sharding or partitioning."
        )
        if arch.queue:
            msg += " A queue can smooth bursts but not a sustained write rate."
        warnings.append(msg)

    if inp.storage_gb > A.DB_SINGLE_NODE_STORAGE_GB:
        warnings.append(
            f"Storage of {inp.storage_gb:.0f} GB is larger than a single database "
            f"node handles comfortably ({A.DB_SINGLE_NODE_STORAGE_GB} GB). "
            "Plan partitioning, archiving, or object storage for large data."
        )

    return warnings