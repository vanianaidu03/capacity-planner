import pytest

from app.engine.sizing import size_architecture
from app.schemas import PlannerInput


def make_input(**overrides):
    base = dict(users=100_000, peak_rps=1000, read_write_ratio=80, storage_gb=100)
    base.update(overrides)
    return PlannerInput(**base)


def test_medium_read_heavy_app():
    arch, load = size_architecture(make_input(peak_rps=3000, needs_async_processing=True))
    assert arch.api_servers == 10          # 3000 / (500 * 0.6)
    assert arch.cache is True
    assert arch.queue is True
    assert arch.db_replicas == 1
    assert load.db_read_qps == pytest.approx(480)    # 2400 reads * (1 - 0.8)
    assert load.db_write_qps == pytest.approx(600)
    assert load.server_utilisation == pytest.approx(0.6)


def test_low_traffic_still_has_redundancy():
    arch, _ = size_architecture(make_input(peak_rps=100, read_write_ratio=90))
    assert arch.api_servers == 2           # minimum, avoids a single point of failure
    assert arch.db_replicas == 1
    assert arch.queue is False


def test_write_heavy_app_skips_cache_and_adds_queue():
    arch, load = size_architecture(make_input(peak_rps=1000, read_write_ratio=50))
    assert arch.cache is False
    assert arch.queue is True
    assert load.cache_hit_rate == 0
    assert load.db_read_qps == pytest.approx(500)


def test_traffic_spike_scales_servers():
    arch, load = size_architecture(make_input(peak_rps=20_000))
    assert arch.api_servers == 67
    assert load.db_write_qps == pytest.approx(4000)   # beyond one primary's capacity


def test_small_app_skips_cache_and_queue():
    arch, load = size_architecture(make_input(peak_rps=116, read_write_ratio=80))
    assert arch.cache is False
    assert arch.queue is False
    assert arch.api_servers == 2
    assert load.db_read_qps == pytest.approx(92.8)


def test_async_request_still_adds_queue_for_small_apps():
    arch, _ = size_architecture(make_input(peak_rps=116, needs_async_processing=True))
    assert arch.queue is True