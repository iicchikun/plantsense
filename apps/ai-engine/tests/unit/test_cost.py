import pytest

from ai_engine.core.cost import llm_cost_usd


def test_prices_fresh_cached_written_and_output_tokens() -> None:
    cost = llm_cost_usd(
        "claude-haiku-5-5",
        input_tokens=1_000_000,
        cached_tokens=600_000,
        cache_write_tokens=200_000,
        output_tokens=100_000,
    )
    # 0.2M fresh x 0.10 + 0.6M read x 0.01 + 0.2M written x 0.125 + 0.1M out x 0.50
    assert cost == pytest.approx(0.02 + 0.006 + 0.025 + 0.05)


def test_unknown_model_has_no_price() -> None:
    kw = {"input_tokens": 10, "cached_tokens": 0, "cache_write_tokens": 0, "output_tokens": 1}
    assert llm_cost_usd("some-other-model", **kw) is None
