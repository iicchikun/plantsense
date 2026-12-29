from collections.abc import Sequence

import pytest

from ai_engine.core.errors import DiagnosisError
from ai_engine.jobs.diagnose import Reconcile, with_fallback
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


def test_without_a_fallback_the_primary_is_used_as_is() -> None:
    primary = failing("llm_rate_limited")
    assert with_fallback(primary, None) is primary
