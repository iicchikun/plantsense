from collections.abc import Sequence

import pytest

from ai_engine.core.errors import DiagnosisError
from ai_engine.jobs import model_chain as chain
from ai_engine.jobs.diagnose import Reconcile
from ai_engine.jobs.model_chain import with_fallback
from diagnosis_contract import Diagnosis, EncodedPhoto, SpecialistSources
from tests.conftest import JPEG
from tests.factories import diagnosis, sources

FALLBACK_ANSWER = diagnosis(summary="From the fallback model.")


def failing(code: str) -> Reconcile:
    async def run(_photos: Sequence[EncodedPhoto], _sources: SpecialistSources) -> Diagnosis:
        raise DiagnosisError(code, 503, "nope")

    return run


async def fallback(_photos: Sequence[EncodedPhoto], _sources: SpecialistSources) -> Diagnosis:
    return FALLBACK_ANSWER


@pytest.mark.parametrize(
    "code", ["llm_rate_limited", "llm_unavailable", "llm_timeout", "llm_unparseable"]
)
async def test_asks_the_fallback_when_the_primary_is_out(code: str) -> None:
    run = with_fallback(failing(code), fallback)
    assert await run([JPEG], sources()) == FALLBACK_ANSWER


@pytest.mark.parametrize("code", ["llm_refused", "llm_truncated"])
async def test_keeps_answer_problems_as_errors(code: str) -> None:
    with pytest.raises(DiagnosisError) as raised:
        await with_fallback(failing(code), fallback)([JPEG], sources())
    assert raised.value.code == code


class FakeModel:
    """Raises each given error in turn, then answers."""

    def __init__(self, *errors: DiagnosisError) -> None:
        self.errors = list(errors)
        self.calls = 0

    async def __call__(self, _photos: Sequence[EncodedPhoto], _s: SpecialistSources) -> Diagnosis:
        self.calls += 1
        if self.errors:
            raise self.errors.pop(0)
        return FALLBACK_ANSWER


BUSY = DiagnosisError("llm_unavailable", 503, "busy")


@pytest.fixture
def clock(monkeypatch: pytest.MonkeyPatch) -> list[float]:
    now = [1000.0]
    monkeypatch.setattr(chain.time, "monotonic", lambda: now[0])
    monkeypatch.setattr(chain, "RETRY_DELAY_S", 0.0)
    return now


@pytest.mark.usefixtures("clock")
async def test_a_briefly_busy_first_model_is_asked_again() -> None:
    first, second = FakeModel(BUSY), FakeModel()
    assert await chain.model_chain(first, second)([JPEG], sources()) == FALLBACK_ANSWER
    assert (first.calls, second.calls) == (2, 0)


@pytest.mark.usefixtures("clock")
async def test_walks_down_the_chain_until_a_model_answers() -> None:
    first, second, third = FakeModel(BUSY, BUSY), FakeModel(BUSY), FakeModel()
    await chain.model_chain(first, second, third)([JPEG], sources())
    assert (first.calls, second.calls, third.calls) == (2, 1, 1)


async def test_a_slow_failure_is_not_retried(clock: list[float]) -> None:
    calls = 0

    async def slow(_photos: Sequence[EncodedPhoto], _s: SpecialistSources) -> Diagnosis:
        nonlocal calls
        calls += 1
        clock[0] += chain.QUICK_FAILURE_S + 1
        raise BUSY

    with pytest.raises(DiagnosisError):
        await chain.with_retry(slow)([JPEG], sources())
    assert calls == 1


@pytest.mark.parametrize(
    ("retry_after_s", "waits"),
    [(300.0, 300.0), (None, chain.DEFAULT_COOLDOWN_S), (90_000.0, chain.MAX_COOLDOWN_S)],
)
async def test_skips_a_model_over_its_limit_until_it_is_due_back(
    clock: list[float], retry_after_s: float | None, waits: float
) -> None:
    limited = DiagnosisError("llm_rate_limited", 503, "limit", retry_after_s=retry_after_s)
    model = FakeModel(limited)
    ask = chain.with_cooldown(model)
    for step in (0.0, waits - 1):
        clock[0] += step
        with pytest.raises(DiagnosisError) as raised:
            await ask([JPEG], sources())
        assert raised.value.code == "llm_rate_limited"
    assert model.calls == 1
    clock[0] += 1
    assert await ask([JPEG], sources()) == FALLBACK_ANSWER
