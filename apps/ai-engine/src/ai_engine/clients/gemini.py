from collections.abc import Sequence
from typing import Final

import httpx
import structlog
from google import genai
from google.genai import errors, types
from pydantic import SecretStr, ValidationError

from ai_engine.core.errors import DiagnosisError
from ai_engine.core.photos import photo_bytes
from ai_engine.core.prompt import render_evidence
from diagnosis_contract import Diagnosis, EncodedPhoto, SpecialistSources

# Flash-Lite answers in 3 to 8 s; two models and Groq must all fit in the job budget
TIMEOUT_MS: Final = 20_000
REFUSED: Final = {
    types.FinishReason.SAFETY,
    types.FinishReason.PROHIBITED_CONTENT,
    types.FinishReason.BLOCKLIST,
    types.FinishReason.SPII,
}

log = structlog.get_logger()


def gemini_client(api_key: SecretStr) -> genai.Client:
    """One client per process; built in the app lifespan."""
    return genai.Client(
        api_key=api_key.get_secret_value(), http_options=types.HttpOptions(timeout=TIMEOUT_MS)
    )


def _image(photo: EncodedPhoto) -> types.Part:
    return types.Part.from_bytes(data=photo_bytes(photo), mime_type=photo.media_type.value)


def _log_usage(model: str, usage: types.GenerateContentResponseUsageMetadata | None) -> None:
    # Counts only; prompts, photos and answers are never logged
    log.info(
        "llm.usage",
        provider="gemini",
        model=model,
        input_tokens=usage.prompt_token_count if usage else None,
        output_tokens=usage.candidates_token_count if usage else None,
        thinking_tokens=usage.thoughts_token_count if usage else None,
    )


async def reconcile(
    llm: genai.Client,
    *,
    model: str,
    system: str,
    photos: Sequence[EncodedPhoto],
    sources: SpecialistSources,
) -> Diagnosis:
    """Check the specialists' findings against the photos and write the diagnosis."""
    try:
        # google-genai leaves part of this signature untyped
        resp = await llm.aio.models.generate_content(  # pyright: ignore[reportUnknownMemberType]
            model=model,
            contents=[*map(_image, photos), render_evidence(sources, len(photos))],
            config=types.GenerateContentConfig(
                system_instruction=system,
                response_mime_type="application/json",
                response_json_schema=Diagnosis.model_json_schema(),
            ),
        )
    except httpx.TimeoutException as e:
        raise DiagnosisError("llm_timeout", 504, "The diagnosis took too long") from e
    except httpx.TransportError as e:
        raise DiagnosisError("llm_unavailable", 503, "The model is unavailable") from e
    except errors.APIError as e:
        if e.code == 429:  # noqa: PLR2004 (HTTP status)
            raise DiagnosisError("llm_rate_limited", 503, "Too many checks right now") from e
        if e.code >= 500:  # noqa: PLR2004 (HTTP status)
            raise DiagnosisError("llm_unavailable", 503, "The model is unavailable") from e
        raise

    _log_usage(model, resp.usage_metadata)
    finish = resp.candidates[0].finish_reason if resp.candidates else None
    if finish in REFUSED or (resp.prompt_feedback and resp.prompt_feedback.block_reason):
        raise DiagnosisError("llm_refused", 422, "These photos could not be analysed")
    if finish == types.FinishReason.MAX_TOKENS:
        raise DiagnosisError("llm_truncated", 502, "The diagnosis came back incomplete")
    try:
        return Diagnosis.model_validate_json(resp.text or "")
    except ValidationError as e:
        raise DiagnosisError("llm_unparseable", 502, "The diagnosis came back unreadable") from e
