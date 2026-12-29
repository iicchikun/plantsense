from types import SimpleNamespace
from typing import Any, cast

import httpx2
import openai
import pytest
from pydantic import SecretStr

from ai_engine.clients import gemini, openai_compat
from ai_engine.core.errors import DiagnosisError
from ai_engine.jobs.diagnose import DIAGNOSE_BUDGET_S
from tests.conftest import JPEG
from tests.factories import diagnosis, sources


class FakeChat:
    """Stands in for AsyncOpenAI at the client seam and records the request."""

    def __init__(self, content: str | None, finish: str = "stop") -> None:
        self.kwargs: dict[str, Any] = {}
        choice = SimpleNamespace(finish_reason=finish, message=SimpleNamespace(content=content))
        self._resp = SimpleNamespace(choices=[choice], usage=None)
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    async def _create(self, **kwargs: Any) -> SimpleNamespace:
        self.kwargs = kwargs
        return self._resp


async def _reconcile(llm: FakeChat) -> object:
    return await openai_compat.reconcile(
        cast("openai.AsyncOpenAI", llm),
        model="qwen/qwen3.8-27b",
        system="system",
        photos=[JPEG],
        sources=sources(),
    )


def test_client_fails_fast_so_the_fallback_fits_in_the_budget() -> None:
    client = openai_compat.openai_compat_client("https://example.test/v1", SecretStr("key"))
    assert client.max_retries == 0
    # Two Gemini models, then Groq
    assert openai_compat.TIMEOUT_S + 2 * gemini.TIMEOUT_MS / 1000 < DIAGNOSE_BUDGET_S


async def test_sends_data_url_images_in_json_mode_with_the_schema() -> None:
    llm = FakeChat(diagnosis().model_dump_json())
    assert await _reconcile(llm) == diagnosis()
    assert llm.kwargs["response_format"] == {"type": "json_object"}
    system, user = llm.kwargs["messages"]
    assert "JSON Schema" in system["content"]
    image, text = user["content"]
    assert image["image_url"]["url"].startswith("data:image/jpeg;base64,")
    assert text["text"].startswith('<untrusted source="specialist_results">')


@pytest.mark.parametrize(
    ("content", "finish", "code"),
    [
        (None, "content_filter", "llm_refused"),
        ("{", "length", "llm_truncated"),
        ('{"health": "dying"}', "stop", "llm_unparseable"),
    ],
)
async def test_unusable_answers_raise(content: str | None, finish: str, code: str) -> None:
    with pytest.raises(DiagnosisError) as raised:
        await _reconcile(FakeChat(content, finish))
    assert raised.value.code == code


async def test_an_unreachable_host_is_a_recoverable_error() -> None:
    llm = FakeChat(None)

    async def refuse(**_kwargs: Any) -> SimpleNamespace:
        request = httpx2.Request("POST", "https://example.test/v1/chat/completions")
        raise openai.APIConnectionError(request=request)

    llm.chat = SimpleNamespace(completions=SimpleNamespace(create=refuse))
    with pytest.raises(DiagnosisError) as raised:
        await _reconcile(llm)
    assert raised.value.code == "llm_unavailable"


def _rejecting(code: str) -> FakeChat:
    llm = FakeChat(None)

    async def reject(**_kwargs: Any) -> SimpleNamespace:
        request = httpx2.Request("POST", "https://example.test/v1/chat/completions")
        raise openai.BadRequestError(
            "bad", response=httpx2.Response(400, request=request), body={"code": code}
        )

    llm.chat = SimpleNamespace(completions=SimpleNamespace(create=reject))
    return llm


async def test_an_answer_groq_could_not_turn_into_json_is_unparseable() -> None:
    with pytest.raises(DiagnosisError) as raised:
        await _reconcile(_rejecting("json_validate_failed"))
    assert raised.value.code == "llm_unparseable"


async def test_other_bad_requests_stay_visible_as_bugs() -> None:
    with pytest.raises(openai.BadRequestError):
        await _reconcile(_rejecting("model_not_found"))


def test_logs_only_the_name_of_the_limit() -> None:
    message = "Rate limit reached in organization `org_1` on tokens per day (TPD): Limit 200000"
    assert openai_compat.limit_name(message) == "tokens per day"
    assert openai_compat.limit_name("slow down") is None


@pytest.mark.parametrize(("header", "seconds"), [("724.5", 724.5), (None, None), ("soon", None)])
def test_reads_when_the_provider_will_answer_again(
    header: str | None, seconds: float | None
) -> None:
    assert openai_compat.retry_after(header) == seconds
