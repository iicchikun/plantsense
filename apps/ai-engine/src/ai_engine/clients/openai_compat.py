import re
from collections.abc import Sequence
from typing import Final

import openai
import structlog
from openai.types.chat import ChatCompletionContentPartParam
from pydantic import SecretStr, ValidationError

from ai_engine.core.errors import DiagnosisError
from ai_engine.core.prompt import render_evidence, with_json_instructions
from diagnosis_contract import Diagnosis, EncodedPhoto, SpecialistSources

log = structlog.get_logger()

# Fail fast so the fallback model still fits in the job budget
TIMEOUT_S: Final = 30.0


def openai_compat_client(base_url: str, api_key: SecretStr) -> openai.AsyncOpenAI:
    """Groq, Ollama, OpenRouter: one client for any OpenAI-compatible endpoint."""
    return openai.AsyncOpenAI(
        base_url=base_url,
        api_key=api_key.get_secret_value(),
        timeout=openai.Timeout(TIMEOUT_S, connect=3.0),
        max_retries=0,
    )


def retry_after(header: str | None) -> float | None:
    """Seconds only; the date form is allowed but Groq does not send it."""
    try:
        return float(header) if header else None
    except ValueError:
        return None


def limit_name(message: str) -> str | None:
    """Groq names the limit, e.g. "tokens per day"; the rest holds account ids, so drop it."""
    found = re.search(r"(?:tokens|requests) per (?:minute|day)", message)
    return found.group(0) if found else None


def _image(photo: EncodedPhoto) -> ChatCompletionContentPartParam:
    url = f"data:{photo.media_type.value};base64,{photo.data}"
    return {"type": "image_url", "image_url": {"url": url}}


async def reconcile(
    llm: openai.AsyncOpenAI,
    *,
    model: str,
    system: str,
    photos: Sequence[EncodedPhoto],
    sources: SpecialistSources,
) -> Diagnosis:
    """Same job as the Claude and Gemini clients, through JSON mode plus strict validation."""
    try:
        resp = await llm.chat.completions.create(
            model=model,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": with_json_instructions(system)},
                {
                    "role": "user",
                    "content": [
                        *map(_image, photos),
                        {"type": "text", "text": render_evidence(sources, len(photos))},
                    ],
                },
            ],
        )
    except openai.RateLimitError as e:
        log.warning("llm.rate_limited", model=model, limit=limit_name(str(e)))
        raise DiagnosisError(
            "llm_rate_limited",
            503,
            "Too many checks right now",
            retry_after_s=retry_after(e.response.headers.get("retry-after")),
        ) from e
    except openai.APITimeoutError as e:
        raise DiagnosisError("llm_timeout", 504, "The diagnosis took too long") from e
    except openai.BadRequestError as e:
        # Groq rejects its own model's answer this way when it isn't JSON
        if e.code != "json_validate_failed":
            raise
        raise DiagnosisError("llm_unparseable", 502, "The diagnosis came back unreadable") from e
    except (openai.InternalServerError, openai.APIConnectionError) as e:
        raise DiagnosisError("llm_unavailable", 503, "The model is unavailable") from e

    log.info(
        "llm.usage",
        provider="openai_compatible",
        model=model,
        input_tokens=resp.usage.prompt_tokens if resp.usage else None,
        output_tokens=resp.usage.completion_tokens if resp.usage else None,
    )
    choice = resp.choices[0] if resp.choices else None
    if choice is None or choice.finish_reason == "content_filter":
        raise DiagnosisError("llm_refused", 422, "These photos could not be analysed")
    if choice.finish_reason == "length":
        raise DiagnosisError("llm_truncated", 502, "The diagnosis came back incomplete")
    try:
        return Diagnosis.model_validate_json(choice.message.content or "")
    except ValidationError as e:
        raise DiagnosisError("llm_unparseable", 502, "The diagnosis came back unreadable") from e
