from types import SimpleNamespace
from typing import Any, cast

import openai
import pytest

from ai_engine.clients import openai_compat
from ai_engine.core.errors import DiagnosisError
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
        model="qwen/qwen3.6-27b",
        system="system",
        photos=[JPEG],
        sources=sources(),
    )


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
