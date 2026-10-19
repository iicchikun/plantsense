from types import SimpleNamespace
from typing import Any, cast

import anthropic
import pytest

from ai_engine.clients import claude
from ai_engine.core.errors import DiagnosisError
from diagnosis_contract import NotRunStatus, SpecialistNotRun, SpecialistSources
from tests.conftest import JPEG
from tests.factories import diagnosis

SOURCES = SpecialistSources(
    plant_id=SpecialistNotRun(status=NotRunStatus.skipped, reason="No API key configured"),
    plantnet=SpecialistNotRun(status=NotRunStatus.skipped, reason="No API key configured"),
)
USAGE = SimpleNamespace(
    input_tokens=1000, output_tokens=200, cache_read_input_tokens=0, cache_creation_input_tokens=0
)


class FakeLlm:
    """Stands in for AsyncAnthropic at the client seam and records the request."""

    def __init__(self, stop_reason: str, parsed: object) -> None:
        self.kwargs: dict[str, Any] = {}
        self._resp = SimpleNamespace(
            model="claude-sonnet-5-5", usage=USAGE, stop_reason=stop_reason, parsed_output=parsed
        )
        self.beta = SimpleNamespace(messages=SimpleNamespace(parse=self._parse))

    async def _parse(self, **kwargs: Any) -> SimpleNamespace:
        self.kwargs = kwargs
        return self._resp


async def _reconcile(llm: FakeLlm) -> object:
    return await claude.reconcile(
        cast("anthropic.AsyncAnthropic", llm),
        model="claude-sonnet-5-5",
        system="system",
        photos=[JPEG],
        sources=SOURCES,
    )


async def test_sends_photos_before_fenced_evidence_with_fallback() -> None:
    llm = FakeLlm("end_turn", diagnosis())
    assert await _reconcile(llm) == diagnosis()
    content = llm.kwargs["messages"][0]["content"]
    assert [block["type"] for block in content] == ["image", "text"]
    assert content[1]["text"].startswith('<untrusted source="specialist_results">')
    assert llm.kwargs["fallbacks"] == "default"
    assert "temperature" not in llm.kwargs


@pytest.mark.parametrize(
    ("stop_reason", "parsed", "code"),
    [
        ("refusal", None, "llm_refused"),
        ("max_tokens", None, "llm_truncated"),
        ("end_turn", None, "llm_unparseable"),
    ],
)
async def test_unusable_answers_raise(stop_reason: str, parsed: object, code: str) -> None:
    with pytest.raises(DiagnosisError) as raised:
        await _reconcile(FakeLlm(stop_reason, parsed))
    assert raised.value.code == code
