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
    PlantIdEvidence,
    PlantIdOk,
    PlantNetEvidence,
    PlantNetOk,
    SpecialistNotRun,
    SpecialistSources,
)

type Specialist[T] = Callable[[Sequence[EncodedPhoto]], Awaitable[T]]
type Reconcile = Callable[[Sequence[EncodedPhoto], SpecialistSources], Awaitable[Diagnosis]]

DIAGNOSE_BUDGET_S: Final = 90.0
# Worth asking the fallback model; a refusal is not
RECOVERABLE: Final = frozenset(
    {"llm_rate_limited", "llm_unavailable", "llm_timeout", "llm_unparseable"}
)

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


def with_fallback(primary: Reconcile, fallback: Reconcile | None) -> Reconcile:
    """Ask the fallback model when the primary is rate limited, down, slow or unreadable."""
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
) -> SpecialistSources:
    """Ask every photo specialist in parallel."""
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
    return SpecialistSources(
        plant_id=plant_id_outcome,
        plantnet=plantnet_outcome,
    )


async def diagnose(
    photos: Sequence[EncodedPhoto],
    *,
    plant_id: Specialist[PlantIdEvidence] | None,
    plantnet: Specialist[PlantNetEvidence] | None,
    reconcile: Reconcile,
) -> DiagnoseResponse:
    try:
        async with asyncio.timeout(DIAGNOSE_BUDGET_S):
            sources = await gather_sources(photos, plant_id=plant_id, plantnet=plantnet)
            diagnosis = await reconcile(photos, sources)
    except TimeoutError as e:
        raise DiagnosisError("diagnosis_timeout", 504, "The diagnosis took too long") from e
    return DiagnoseResponse(diagnosis=diagnosis, sources=sources)
