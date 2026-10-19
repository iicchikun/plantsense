from collections.abc import Sequence
from typing import Final

import httpx
from pydantic import BaseModel

from ai_engine.core.errors import SpecialistError
from diagnosis_contract import (
    DiseaseCandidate,
    EncodedPhoto,
    PlantIdCare,
    PlantIdEvidence,
    SpeciesCandidate,
    WateringRange,
)

PLANT_ID_URL: Final = "https://plant.id/api/v3/identification"
DETAILS: Final = ",".join(
    [
        "common_names",
        "url",
        "description",
        "treatment",
        "watering",
        "best_watering",
        "best_light_condition",
        "best_soil_type",
        "toxicity",
        "propagation_methods",
    ]
)
WATERING_SCALE: Final = range(1, 4)
TOP_N: Final = 3


class _Evaluation(BaseModel):
    probability: float


class _Watering(BaseModel):
    min: int | None = None
    max: int | None = None


class _SpeciesDetails(BaseModel):
    common_names: list[str] | None = None
    url: str | None = None
    watering: _Watering | None = None
    best_watering: str | None = None
    best_light_condition: str | None = None
    best_soil_type: str | None = None
    toxicity: str | None = None
    propagation_methods: list[str] | None = None


class _Species(BaseModel):
    name: str
    probability: float
    details: _SpeciesDetails | None = None


class _DiseaseDetails(BaseModel):
    description: str | None = None
    treatment: dict[str, list[str]] | None = None


class _Disease(BaseModel):
    name: str
    probability: float
    redundant: bool = False
    details: _DiseaseDetails | None = None


class _SpeciesList(BaseModel):
    suggestions: list[_Species]


class _DiseaseList(BaseModel):
    suggestions: list[_Disease]


class _Result(BaseModel):
    is_plant: _Evaluation
    is_healthy: _Evaluation
    classification: _SpeciesList
    disease: _DiseaseList | None = None


class _Response(BaseModel):
    result: _Result


def _species(s: _Species) -> SpeciesCandidate:
    names = (s.details.common_names if s.details else None) or []
    return SpeciesCandidate(scientific_name=s.name, common_names=names, probability=s.probability)


def _watering(w: _Watering | None) -> WateringRange | None:
    # Plant.id's 1 (dry) to 3 (wet) scale; anything else is dropped rather than failing the call
    if w is None or w.min is None or w.max is None:
        return None
    if w.min not in WATERING_SCALE or w.max not in WATERING_SCALE:
        return None
    return WateringRange(min=w.min, max=w.max)


def _care(top: _Species | None) -> PlantIdCare | None:
    if top is None or top.details is None:
        return None
    d = top.details
    return PlantIdCare(
        wiki_url=d.url,
        watering=_watering(d.watering),
        best_watering=d.best_watering,
        best_light_condition=d.best_light_condition,
        best_soil_type=d.best_soil_type,
        toxicity=d.toxicity,
        propagation_methods=d.propagation_methods or [],
    )


def _disease(d: _Disease) -> DiseaseCandidate:
    details = d.details or _DiseaseDetails()
    return DiseaseCandidate(
        name=d.name,
        probability=d.probability,
        description=details.description,
        treatment=details.treatment,
    )


def to_evidence(body: bytes) -> PlantIdEvidence:
    result = _Response.model_validate_json(body).result
    diseases = [
        d for d in (result.disease.suggestions if result.disease else []) if not d.redundant
    ]
    species = result.classification.suggestions
    return PlantIdEvidence(
        is_plant_probability=result.is_plant.probability,
        is_healthy_probability=result.is_healthy.probability,
        species=[_species(s) for s in species[:TOP_N]],
        diseases=[_disease(d) for d in diseases[:TOP_N]],
        care=_care(species[0] if species else None),
    )


async def assess(
    http: httpx.AsyncClient, api_key: str, photos: Sequence[EncodedPhoto]
) -> PlantIdEvidence:
    """Species and health assessment in one Plant.id v3 call."""
    res = await http.post(
        PLANT_ID_URL,
        params={"details": DETAILS},
        headers={"Api-Key": api_key},
        json={"images": [p.data for p in photos], "health": "all", "similar_images": False},
    )
    if res.is_error:
        raise SpecialistError(f"Plant.id responded {res.status_code}")
    return to_evidence(res.content)
