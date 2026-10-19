from dataclasses import dataclass
from typing import Final


@dataclass(frozen=True, slots=True)
class Price:
    """USD per million tokens."""

    input: float
    output: float
    cache_write: float
    cache_read: float


# Anthropic list prices checked 2026-10-16; cache writes are 5-minute (1.25x), reads 0.1x
PRICES: Final = {
    "claude-haiku-5-5": Price(input=0.10, output=0.50, cache_write=0.125, cache_read=0.01),
    "claude-sonnet-5-5": Price(input=2.00, output=10.00, cache_write=2.50, cache_read=0.20),
    "claude-opus-5-5": Price(input=4.00, output=20.00, cache_write=5.00, cache_read=0.20),
}


def llm_cost_usd(
    model: str,
    *,
    input_tokens: int,
    cached_tokens: int,
    cache_write_tokens: int,
    output_tokens: int,
) -> float | None:
    """Cost of one model's usage; input_tokens includes cached and cache-write tokens."""
    price = PRICES.get(model)
    if price is None:
        return None
    fresh = max(input_tokens - cached_tokens - cache_write_tokens, 0)
    total = (
        fresh * price.input
        + cached_tokens * price.cache_read
        + cache_write_tokens * price.cache_write
        + output_tokens * price.output
    )
    return round(total / 1_000_000, 6)
