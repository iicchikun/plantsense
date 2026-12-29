from contextlib import AsyncExitStack
from dataclasses import dataclass
from functools import partial
from typing import Annotated

import httpx
from fastapi import Depends, Request
from pydantic import SecretStr

from ai_engine.clients import claude, gemini, openai_compat, plant_id, plantnet
from ai_engine.jobs.diagnose import Reconcile, Specialist
from ai_engine.jobs.model_chain import model_chain
from ai_engine.settings import LlmProvider, Settings
from diagnosis_contract import PlantIdEvidence, PlantNetEvidence


@dataclass(frozen=True, slots=True)
class Diagnosers:
    """The diagnose job's collaborators, bound once at startup."""

    plant_id: Specialist[PlantIdEvidence] | None
    plantnet: Specialist[PlantNetEvidence] | None
    reconcile: Reconcile


def _key(secret: SecretStr | None) -> str | None:
    return secret.get_secret_value() if secret else None


def _required(secret: SecretStr | None) -> SecretStr:
    # Settings already refused to start without the key of a chosen provider
    assert secret is not None  # noqa: S101
    return secret


async def open_reconciler(
    provider: LlmProvider, settings: Settings, system: str, stack: AsyncExitStack
) -> Reconcile:
    """Opens the provider's client on the stack, so the lifespan closes it."""
    match provider:
        case "gemini":
            client = gemini.gemini_client(_required(settings.gemini_api_key))
            stack.push_async_callback(client.aio.aclose)
            return lambda photos, sources: gemini.reconcile(
                client, model=settings.gemini_model, system=system, photos=photos, sources=sources
            )
        case "openai_compatible":
            compat = await stack.enter_async_context(
                openai_compat.openai_compat_client(
                    settings.openai_compat_base_url, _required(settings.openai_compat_api_key)
                )
            )
            model = settings.openai_compat_model
            return lambda photos, sources: openai_compat.reconcile(
                compat, model=model, system=system, photos=photos, sources=sources
            )
        case "claude":
            llm = await stack.enter_async_context(
                claude.llm_client(_required(settings.anthropic_api_key))
            )
            return lambda photos, sources: claude.reconcile(
                llm, model=settings.claude_model, system=system, photos=photos, sources=sources
            )


def models_in_order(settings: Settings) -> list[tuple[LlmProvider, Settings]]:
    """The chosen provider, then the fallback; Gemini brings its backup model along."""
    backup = settings.model_copy(update={"gemini_model": settings.gemini_backup_model})
    fallback = settings.llm_fallback
    providers: list[LlmProvider] = [settings.llm_provider]
    if fallback and fallback != settings.llm_provider:
        providers.append(fallback)
    return [
        (provider, choice)
        for provider in providers
        for choice in ([settings, backup] if provider == "gemini" else [settings])
    ]


async def build_diagnosers(
    settings: Settings, http: httpx.AsyncClient, system: str, stack: AsyncExitStack
) -> Diagnosers:
    plant_id_key, plantnet_key = _key(settings.plant_id_api_key), _key(settings.plantnet_api_key)
    first, *others = [
        await open_reconciler(provider, choice, system, stack)
        for provider, choice in models_in_order(settings)
    ]
    return Diagnosers(
        plant_id=partial(plant_id.assess, http, plant_id_key) if plant_id_key else None,
        plantnet=partial(plantnet.assess, http, plantnet_key) if plantnet_key else None,
        reconcile=model_chain(first, *others),
    )


def get_diagnosers(request: Request) -> Diagnosers:
    diagnosers: Diagnosers = request.app.state.diagnosers
    return diagnosers


DiagnosersDep = Annotated[Diagnosers, Depends(get_diagnosers)]
