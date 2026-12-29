from collections.abc import Sequence
from typing import Final

import anthropic
import structlog
from anthropic.types.beta import BetaImageBlockParam, BetaTextBlockParam, BetaUsage
from pydantic import SecretStr

from ai_engine.core.cost import llm_cost_usd
from ai_engine.core.errors import DiagnosisError
from ai_engine.core.prompt import render_evidence
from diagnosis_contract import Diagnosis, EncodedPhoto, SpecialistSources

MAX_TOKENS: Final = 16_000
FALLBACK_BETA: Final = "server-side-fallback-2026-07-01"

log = structlog.get_logger()


def llm_client(api_key: SecretStr) -> anthropic.AsyncAnthropic:
    """One client per process; built in the app lifespan."""
    return anthropic.AsyncAnthropic(
        api_key=api_key.get_secret_value(),
        timeout=anthropic.Timeout(60.0, connect=3.0),
        max_retries=2,
    )


def _image(photo: EncodedPhoto) -> BetaImageBlockParam:
    return {
        "type": "image",
        "source": {"type": "base64", "media_type": photo.media_type.value, "data": photo.data},
    }


def _log_usage(model: str, usage: BetaUsage) -> None:
    cached = usage.cache_read_input_tokens or 0
    written = usage.cache_creation_input_tokens or 0
    cost = llm_cost_usd(
        model,
        input_tokens=usage.input_tokens + cached + written,
        cached_tokens=cached,
        cache_write_tokens=written,
        output_tokens=usage.output_tokens,
    )
    # Counts and cost only; prompts, photos and answers are never logged
    log.info(
        "llm.usage",
        provider="claude",
        model=model,
        input_tokens=usage.input_tokens,
        cache_read_input_tokens=cached,
        cache_creation_input_tokens=written,
        output_tokens=usage.output_tokens,
        cost_usd=cost,
    )


async def reconcile(
    llm: anthropic.AsyncAnthropic,
    *,
    model: str,
    system: str,
    photos: Sequence[EncodedPhoto],
    sources: SpecialistSources,
) -> Diagnosis:
    """Check the specialists' findings against the photos and write the diagnosis."""
    evidence: BetaTextBlockParam = {"type": "text", "text": render_evidence(sources, len(photos))}
    try:
        resp = await llm.beta.messages.parse(
            model=model,
            max_tokens=MAX_TOKENS,
            betas=[FALLBACK_BETA],
            fallbacks="default",
            output_config={"effort": "medium"},
            system=system,
            messages=[{"role": "user", "content": [*map(_image, photos), evidence]}],
            output_format=Diagnosis,
        )
    except anthropic.RateLimitError as e:
        raise DiagnosisError("llm_rate_limited", 503, "Too many checks right now") from e
    except anthropic.APITimeoutError as e:
        raise DiagnosisError("llm_timeout", 504, "The diagnosis took too long") from e
    except (anthropic.InternalServerError, anthropic.APIConnectionError) as e:
        raise DiagnosisError("llm_unavailable", 503, "The model is unavailable") from e

    _log_usage(resp.model, resp.usage)
    match resp.stop_reason:
        case "refusal":
            raise DiagnosisError("llm_refused", 422, "These photos could not be analysed")
        case "max_tokens":
            raise DiagnosisError("llm_truncated", 502, "The diagnosis came back incomplete")
        case _:
            pass
    if resp.parsed_output is None:
        raise DiagnosisError("llm_unparseable", 502, "The diagnosis came back unreadable")
    return resp.parsed_output
