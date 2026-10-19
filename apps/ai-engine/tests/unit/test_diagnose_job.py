import asyncio
from collections.abc import Sequence

import httpx
import pytest

from ai_engine.core.errors import DiagnosisError, SpecialistError
from ai_engine.jobs import diagnose as job
from diagnosis_contract import (
    Diagnosis,
    EncodedPhoto,
    NotRunStatus,
    PerenualCare,
    PlantIdEvidence,
    PlantIdOk,
    PlantNetEvidence,
    PlantNetOk,
    SpecialistNotRun,
    SpecialistSources,
)
from tests.conftest import JPEG
from tests.factories import diagnosis, plant_id_evidence, plantnet_evidence


class Recorder:
    def __init__(self) -> None:
        self.sources: SpecialistSources | None = None

    async def __call__(
        self, _photos: Sequence[EncodedPhoto], sources: SpecialistSources
    ) -> Diagnosis:
        self.sources = sources
        return diagnosis()


async def _plant_id(_photos: Sequence[EncodedPhoto]) -> PlantIdEvidence:
    return plant_id_evidence()


async def _plantnet(_photos: Sequence[EncodedPhoto]) -> PlantNetEvidence:
    return plantnet_evidence()


async def test_passes_both_specialists_to_claude() -> None:
    reconcile = Recorder()
    result = await job.diagnose([JPEG], plant_id=_plant_id, plantnet=_plantnet, reconcile=reconcile)
    assert reconcile.sources == result.sources
    assert isinstance(result.sources.plant_id, PlantIdOk)
    assert isinstance(result.sources.plantnet, PlantNetOk)


async def test_missing_keys_are_skipped_not_fatal() -> None:
    result = await job.diagnose([JPEG], plant_id=None, plantnet=None, reconcile=Recorder())
    assert result.sources.plant_id == SpecialistNotRun(
        status=NotRunStatus.skipped, reason="No API key configured"
    )
    assert result.diagnosis == diagnosis()


@pytest.mark.parametrize(
    ("error", "reason"),
    [
        (SpecialistError("Plant.id responded 401"), "Plant.id responded 401"),
        (httpx.ReadTimeout("slow"), "Plant.id timed out"),
        (httpx.ConnectError("down"), "Plant.id could not be reached"),
    ],
)
async def test_a_failing_specialist_is_reported_with_a_safe_reason(
    error: Exception, reason: str
) -> None:
    async def failing(_photos: Sequence[EncodedPhoto]) -> PlantIdEvidence:
        raise error

    result = await job.diagnose([JPEG], plant_id=failing, plantnet=_plantnet, reconcile=Recorder())
    assert result.sources.plant_id == SpecialistNotRun(status=NotRunStatus.failed, reason=reason)
    assert isinstance(result.sources.plantnet, PlantNetOk)


async def test_budget_overrun_is_a_timeout_error(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(job, "DIAGNOSE_BUDGET_S", 0.01)

    async def slow(_photos: Sequence[EncodedPhoto], _sources: SpecialistSources) -> Diagnosis:
        await asyncio.sleep(1)
        return diagnosis()

    with pytest.raises(DiagnosisError) as raised:
        await job.diagnose([JPEG], plant_id=None, plantnet=None, reconcile=slow)
    assert (raised.value.code, raised.value.status) == ("diagnosis_timeout", 504)


async def test_looks_up_care_for_the_most_confident_species() -> None:
    asked: list[str] = []

    async def lookup(name: str) -> PerenualCare | None:
        asked.append(name)
        return PerenualCare(
            species_id=2193,
            common_name="Swiss cheese plant",
            scientific_name=name,
            watering="Average",
            watering_interval=None,
            sunlight=[],
            care_level=None,
            indoor=None,
            poisonous_to_pets=None,
            poisonous_to_humans=None,
            description=None,
        )

    result = await job.diagnose(
        [JPEG], plant_id=None, plantnet=_plantnet, reconcile=Recorder(), care_lookup=lookup
    )
    assert asked == ["Monstera deliciosa"]
    assert result.sources.perenual is not None
    assert result.sources.perenual.status == "ok"


async def test_skips_care_lookup_without_a_species_name() -> None:
    async def lookup(_name: str) -> PerenualCare | None:
        raise AssertionError("must not be called")

    result = await job.diagnose(
        [JPEG], plant_id=None, plantnet=None, reconcile=Recorder(), care_lookup=lookup
    )
    assert result.sources.perenual == SpecialistNotRun(
        status=NotRunStatus.skipped, reason="No confident species name from Plant.id or PlantNet"
    )


async def test_a_species_outside_the_free_plan_is_skipped_with_a_reason() -> None:
    async def lookup(_name: str) -> PerenualCare | None:
        return None

    result = await job.diagnose(
        [JPEG], plant_id=None, plantnet=_plantnet, reconcile=Recorder(), care_lookup=lookup
    )
    assert result.sources.perenual == SpecialistNotRun(
        status=NotRunStatus.skipped, reason="Not in Perenual's free species list"
    )
