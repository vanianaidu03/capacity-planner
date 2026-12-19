from app.engine.bottlenecks import detect_bottlenecks
from app.engine.sizing import size_architecture
from app.schemas import PlannerInput


def run(**overrides):
    base = dict(users=100_000, peak_rps=1000, read_write_ratio=80, storage_gb=100)
    base.update(overrides)
    inp = PlannerInput(**base)
    arch, load = size_architecture(inp)
    return detect_bottlenecks(inp, arch, load)


def test_modest_load_has_no_bottlenecks():
    assert run() == []


def test_write_bottleneck_at_high_traffic():
    result = run(peak_rps=20_000)
    assert any("writes" in w for w in result)


def test_storage_bottleneck():
    result = run(storage_gb=5000)
    assert any("Storage" in w for w in result)