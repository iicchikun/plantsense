from dataclasses import dataclass
from functools import partial
from typing import Annotated

import anthropic
import httpx
from fastapi import Depends, Request
from pydantic import SecretStr

from ai_engine.clients import claude, plant_id, plantnet
from ai_engine.jobs.diagnose import Reconcile, Specialist
from ai_engine.settings import Settings
from diagnosis_contract import PlantIdEvidence, PlantNetEvidence


@dataclass(frozen=True, slots=True)
class Diagnosers:
    """The diagnose job's collaborators, bound once at startup."""

    plant_id: Specialist[PlantIdEvidence] | None
    plantnet: Specialist[PlantNetEvidence] | None
    reconcile: Reconcile


def _key(secret: SecretStr | None) -> str | None:
    return secret.get_secret_value() if secret else None


def build_diagnosers(
    settings: Settings, http: httpx.AsyncClient, llm: anthropic.AsyncAnthropic, system: str
) -> Diagnosers:
    plant_id_key, plantnet_key = _key(settings.plant_id_api_key), _key(settings.plantnet_api_key)
    return Diagnosers(
        plant_id=partial(plant_id.assess, http, plant_id_key) if plant_id_key else None,
        plantnet=partial(plantnet.identify, http, plantnet_key) if plantnet_key else None,
        reconcile=lambda photos, sources: claude.reconcile(
            llm, model=settings.diagnose_model, system=system, photos=photos, sources=sources
        ),
    )


def get_diagnosers(request: Request) -> Diagnosers:
    diagnosers: Diagnosers = request.app.state.diagnosers
    return diagnosers


DiagnosersDep = Annotated[Diagnosers, Depends(get_diagnosers)]
