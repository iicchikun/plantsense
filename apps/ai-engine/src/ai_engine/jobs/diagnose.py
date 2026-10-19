import asyncio
from collections.abc import Awaitable, Callable, Sequence
from typing import Final

import httpx
import structlog
from pydantic import ValidationError

from ai_engine.core.errors import DiagnosisError, SpecialistError
from diagnosis_contract import (
    DiagnoseResponse,
    Diagnosis,
    EncodedPhoto,
    NotRunStatus,
    PerenualCare,
    PerenualOk,
    PlantIdEvidence,
    PlantIdOk,
    PlantNetEvidence,
    PlantNetOk,
    SpecialistNotRun,
    SpecialistSources,
)

type Specialist[T] = Callable[[Sequence[EncodedPhoto]], Awaitable[T]]
type CareLookup = Callable[[str], Awaitable[PerenualCare | None]]
type Reconcile = Callable[[Sequence[EncodedPhoto], SpecialistSources], Awaitable[Diagnosis]]

DIAGNOSE_BUDGET_S: Final = 90.0
# Below this, a specialist's top species is too unsure to look up
MIN_SPECIES_PROBABILITY: Final = 0.2
# Worth asking the fallback model; a refusal or bad answer is not
RECOVERABLE: Final = frozenset({"llm_rate_limited", "llm_unavailable", "llm_timeout"})

log = structlog.get_logger()


async def _attempt[T](name: str, run: Callable[[], Awaitable[T]] | None) -> T | SpecialistNotRun:
    """A missing key or a failing specialist never fails the diagnosis."""
    if run is None:
        return SpecialistNotRun(status=NotRunStatus.skipped, reason="No API key configured")
    try:
        return await run()
    except SpecialistError as e:
        reason = str(e)
    except httpx.TimeoutException:
        reason = f"{name} timed out"
    except httpx.HTTPError:
        reason = f"{name} could not be reached"
    except ValidationError:
        reason = f"{name} sent an unexpected response"
    log.warning("specialist.failed", specialist=name, reason=reason)
    return SpecialistNotRun(status=NotRunStatus.failed, reason=reason)


def best_species(
    plant_id: PlantIdOk | SpecialistNotRun, plantnet: PlantNetOk | SpecialistNotRun
) -> str | None:
    """The most confident top species either specialist named."""
    tops = [
        source.data.species[0]
        for source in (plant_id, plantnet)
        if not isinstance(source, SpecialistNotRun) and source.data.species
    ]
    best = max(tops, key=lambda s: s.probability, default=None)
    return best.scientific_name if best and best.probability >= MIN_SPECIES_PROBABILITY else None


async def _care_outcome(
    lookup: CareLookup | None, species: str | None
) -> PerenualOk | SpecialistNotRun:
    if lookup is not None and species is None:
        return SpecialistNotRun(
            status=NotRunStatus.skipped,
            reason="No confident species name from Plant.id or PlantNet",
        )
    run = (lambda: lookup(species)) if lookup is not None and species is not None else None
    care = await _attempt("Perenual", run)
    if isinstance(care, SpecialistNotRun):
        return care
    if care is None:
        return SpecialistNotRun(
            status=NotRunStatus.skipped, reason="Not in Perenual's free species list"
        )
    return PerenualOk(status="ok", data=care)


def with_fallback(primary: Reconcile, fallback: Reconcile | None) -> Reconcile:
    """Ask the fallback model only when the primary is rate limited, down or slow."""
    if fallback is None:
        return primary

    async def run(photos: Sequence[EncodedPhoto], sources: SpecialistSources) -> Diagnosis:
        try:
            return await primary(photos, sources)
        except DiagnosisError as e:
            if e.code not in RECOVERABLE:
                raise
            log.warning("llm.fallback", code=e.code)
            return await fallback(photos, sources)

    return run


async def gather_sources(
    photos: Sequence[EncodedPhoto],
    *,
    plant_id: Specialist[PlantIdEvidence] | None,
    plantnet: Specialist[PlantNetEvidence] | None,
    care_lookup: CareLookup | None = None,
) -> SpecialistSources:
    """Photo specialists in parallel, then Perenual by the best species name."""
    async with asyncio.TaskGroup() as tg:
        plant_id_task = tg.create_task(
            _attempt("Plant.id", (lambda: plant_id(photos)) if plant_id else None)
        )
        plantnet_task = tg.create_task(
            _attempt("PlantNet", (lambda: plantnet(photos)) if plantnet else None)
        )
    pid, pnet = plant_id_task.result(), plantnet_task.result()
    plant_id_outcome = (
        pid if isinstance(pid, SpecialistNotRun) else PlantIdOk(status="ok", data=pid)
    )
    plantnet_outcome = (
        pnet if isinstance(pnet, SpecialistNotRun) else PlantNetOk(status="ok", data=pnet)
    )
    # Perenual is looked up by name, so it waits for the photo specialists
    species = best_species(plant_id_outcome, plantnet_outcome)
    return SpecialistSources(
        plant_id=plant_id_outcome,
        plantnet=plantnet_outcome,
        perenual=await _care_outcome(care_lookup, species),
    )


async def diagnose(
    photos: Sequence[EncodedPhoto],
    *,
    plant_id: Specialist[PlantIdEvidence] | None,
    plantnet: Specialist[PlantNetEvidence] | None,
    reconcile: Reconcile,
    care_lookup: CareLookup | None = None,
) -> DiagnoseResponse:
    try:
        async with asyncio.timeout(DIAGNOSE_BUDGET_S):
            sources = await gather_sources(
                photos, plant_id=plant_id, plantnet=plantnet, care_lookup=care_lookup
            )
            diagnosis = await reconcile(photos, sources)
    except TimeoutError as e:
        raise DiagnosisError("diagnosis_timeout", 504, "The diagnosis took too long") from e
    return DiagnoseResponse(diagnosis=diagnosis, sources=sources)
