import pytest

from app.engine.cost import PricingNotConfigured, estimate_cost
from app.schemas import Architecture

FAKE = {
    "api_server": 30, "load_balancer": 20, "db_primary": 50,
    "db_replica": 50, "cache": 30, "queue": 10, "storage_per_gb": 0.1,
}


def arch(**overrides):
    base = dict(load_balancers=1, api_servers=4, cache=True,
                db_primaries=1, db_replicas=2, queue=True)
    base.update(overrides)
    return Architecture(**base)


def test_total_matches_hand_calculation():
    cost = estimate_cost(arch(), storage_gb=100, pricing=FAKE)
    # 4*30 + 20 + 50 + 2*50 + 100*0.1 + 30 + 10 = 340
    assert cost.total_monthly_usd == pytest.approx(340)


def test_optional_components_are_left_out():
    cost = estimate_cost(arch(cache=False, queue=False), storage_gb=0, pricing=FAKE)
    assert cost.total_monthly_usd == pytest.approx(290)
    assert not any("Cache" in i.name or "Queue" in i.name for i in cost.items)


def test_missing_price_raises_clear_error():
    with pytest.raises(PricingNotConfigured, match="load_balancer"):
        estimate_cost(arch(), storage_gb=100, pricing=dict(FAKE, load_balancer=None))