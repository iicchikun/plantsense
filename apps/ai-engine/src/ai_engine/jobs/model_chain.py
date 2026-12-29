"""Which model writes the diagnosis when one is busy, over its limit or unreadable."""

import asyncio
import time
from collections.abc import Sequence
from functools import reduce
from typing import Final

import structlog

from ai_engine.core.errors import DiagnosisError
from ai_engine.jobs.diagnose import Reconcile
from diagnosis_contract import Diagnosis, EncodedPhoto, SpecialistSources

# Worth asking another model; a refusal is not
RECOVERABLE: Final = frozenset(
    {"llm_rate_limited", "llm_unavailable", "llm_timeout", "llm_unparseable"}
)
RETRY_DELAY_S: Final = 1.0
# A slow failure has used the time a retry would need, so the next model gets it
QUICK_FAILURE_S: Final = 5.0
DEFAULT_COOLDOWN_S: Final = 60.0
# Free limits refill gradually, so check again at least this often
MAX_COOLDOWN_S: Final = 1800.0

log = structlog.get_logger()


def with_retry(ask: Reconcile) -> Reconcile:
    """Ask once more when the model was briefly busy."""

    async def run(photos: Sequence[EncodedPhoto], sources: SpecialistSources) -> Diagnosis:
        started = time.monotonic()
        try:
            return await ask(photos, sources)
        except DiagnosisError as e:
            if e.code != "llm_unavailable" or time.monotonic() - started > QUICK_FAILURE_S:
                raise
        log.info("llm.retry")
        await asyncio.sleep(RETRY_DELAY_S)
        return await ask(photos, sources)

    return run


def with_cooldown(ask: Reconcile) -> Reconcile:
    """Skip a model that hit its limit until it is due back; each process remembers its own."""
    ready_at = 0.0

    async def run(photos: Sequence[EncodedPhoto], sources: SpecialistSources) -> Diagnosis:
        nonlocal ready_at
        if time.monotonic() < ready_at:
            raise DiagnosisError("llm_rate_limited", 503, "Too many checks right now")
        try:
            return await ask(photos, sources)
        except DiagnosisError as e:
            if e.code == "llm_rate_limited":
                wait = min(e.retry_after_s or DEFAULT_COOLDOWN_S, MAX_COOLDOWN_S)
                ready_at = time.monotonic() + wait
                log.warning("llm.cooldown", seconds=round(wait))
            raise

    return run


def with_fallback(primary: Reconcile, fallback: Reconcile) -> Reconcile:
    """Ask the fallback model when the primary is rate limited, down, slow or unreadable."""

    async def run(photos: Sequence[EncodedPhoto], sources: SpecialistSources) -> Diagnosis:
        try:
            return await primary(photos, sources)
        except DiagnosisError as e:
            if e.code not in RECOVERABLE:
                raise
            log.warning("llm.fallback", code=e.code)
            return await fallback(photos, sources)

    return run


def model_chain(first: Reconcile, *others: Reconcile) -> Reconcile:
    """Models in order of preference; only the first is worth a retry."""
    return reduce(with_fallback, map(with_cooldown, others), with_cooldown(with_retry(first)))
