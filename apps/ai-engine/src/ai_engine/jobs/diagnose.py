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

log = structlog.get_logger()


async def _attempt[T](
    name: str, run: Specialist[T] | None, photos: Sequence[EncodedPhoto]
) -> T | SpecialistNotRun:
    """A missing key or a failing specialist never fails the diagnosis."""
    if run is None:
        return SpecialistNotRun(status=NotRunStatus.skipped, reason="No API key configured")
    try:
        return await run(photos)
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


async def diagnose(
    photos: Sequence[EncodedPhoto],
    *,
    plant_id: Specialist[PlantIdEvidence] | None,
    plantnet: Specialist[PlantNetEvidence] | None,
    reconcile: Reconcile,
) -> DiagnoseResponse:
    try:
        async with asyncio.timeout(DIAGNOSE_BUDGET_S):
            async with asyncio.TaskGroup() as tg:
                plant_id_task = tg.create_task(_attempt("Plant.id", plant_id, photos))
                plantnet_task = tg.create_task(_attempt("PlantNet", plantnet, photos))
            pid, pnet = plant_id_task.result(), plantnet_task.result()
            sources = SpecialistSources(
                plant_id=pid
                if isinstance(pid, SpecialistNotRun)
                else PlantIdOk(status="ok", data=pid),
                plantnet=pnet
                if isinstance(pnet, SpecialistNotRun)
                else PlantNetOk(status="ok", data=pnet),
            )
            diagnosis = await reconcile(photos, sources)
    except TimeoutError as e:
        raise DiagnosisError("diagnosis_timeout", 504, "The diagnosis took too long") from e
    return DiagnoseResponse(diagnosis=diagnosis, sources=sources)
