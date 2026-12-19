import pytest

from app.engine.bottlenecks import detect_bottlenecks
from app.engine.scoring import availability_percent, scalability_score
from app.engine.sizing import size_architecture
from app.schemas import Architecture, PlannerInput


def scenario(**overrides):
    base = dict(users=100_000, peak_rps=1000, read_write_ratio=80, storage_gb=100)
    base.update(overrides)
    inp = PlannerInput(**base)
    arch, load = size_architecture(inp)
    return arch, load, detect_bottlenecks(inp, arch, load)


def test_healthy_design_scores_100():
    _, load, issues = scenario()
    assert scalability_score(load, issues) == 100


def test_thin_write_headroom_costs_points():
    _, load, issues = scenario(peak_rps=3000)
    assert issues == []
    assert scalability_score(load, issues) == 90


def test_bottleneck_lowers_score():
    _, load, issues = scenario(peak_rps=20_000)
    assert scalability_score(load, issues) == 60


def test_availability_improves_with_redundancy():
    single = Architecture(load_balancers=1, api_servers=1, cache=False,
                          db_primaries=1, db_replicas=0, queue=False)
    redundant = single.model_copy(update={"api_servers": 2, "db_replicas": 1})
    assert availability_percent(single) == pytest.approx(99.79, abs=0.01)
    assert availability_percent(redundant) == pytest.approx(99.99, abs=0.01)