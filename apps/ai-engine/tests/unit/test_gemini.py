from types import SimpleNamespace
from typing import Any, cast

import httpx
import pytest
from google import genai
from google.genai import errors, types

from ai_engine.clients import gemini
from ai_engine.core.errors import DiagnosisError
from tests.conftest import JPEG
from tests.factories import diagnosis, sources


class FakeGemini:
    """Stands in for genai.Client at the client seam and records the request."""

    def __init__(
        self, text: str = "", finish: types.FinishReason = types.FinishReason.STOP
    ) -> None:
        self.kwargs: dict[str, Any] = {}
        self.error: Exception | None = None
        self._resp = SimpleNamespace(
            text=text,
            usage_metadata=None,
            prompt_feedback=None,
            candidates=[SimpleNamespace(finish_reason=finish)],
        )
        self.aio = SimpleNamespace(models=SimpleNamespace(generate_content=self._generate))

    async def _generate(self, **kwargs: Any) -> SimpleNamespace:
        self.kwargs = kwargs
        if self.error:
            raise self.error
        return self._resp


async def _reconcile(llm: FakeGemini) -> object:
    return await gemini.reconcile(
        cast("genai.Client", llm),
        model="gemini-flash-latest",
        system="system",
        photos=[JPEG],
        sources=sources(),
    )


async def test_sends_image_parts_then_fenced_evidence_and_parses_json() -> None:
    llm = FakeGemini(text=diagnosis().model_dump_json())
    assert await _reconcile(llm) == diagnosis()
    contents = llm.kwargs["contents"]
    assert isinstance(contents[0], types.Part)
    assert contents[1].startswith('<untrusted source="specialist_results">')
    config = llm.kwargs["config"]
    assert config.response_mime_type == "application/json"
    assert config.system_instruction == "system"


@pytest.mark.parametrize(
    ("finish", "text", "code"),
    [
        (types.FinishReason.SAFETY, "", "llm_refused"),
        (types.FinishReason.MAX_TOKENS, "", "llm_truncated"),
        (types.FinishReason.STOP, '{"is_plant": true}', "llm_unparseable"),
    ],
)
async def test_unusable_answers_raise(finish: types.FinishReason, text: str, code: str) -> None:
    with pytest.raises(DiagnosisError) as raised:
        await _reconcile(FakeGemini(text=text, finish=finish))
    assert raised.value.code == code


async def test_an_unreachable_model_is_a_recoverable_error() -> None:
    llm = FakeGemini()
    llm.error = httpx.ConnectError("refused")
    with pytest.raises(DiagnosisError) as raised:
        await _reconcile(llm)
    assert raised.value.code == "llm_unavailable"


@pytest.mark.parametrize(("status", "code"), [(429, "llm_rate_limited"), (503, "llm_unavailable")])
async def test_quota_and_outages_are_recoverable_errors(status: int, code: str) -> None:
    llm = FakeGemini()
    llm.error = errors.APIError(status, {"error": {"message": "x", "status": "X"}})
    with pytest.raises(DiagnosisError) as raised:
        await _reconcile(llm)
    assert raised.value.code == code
