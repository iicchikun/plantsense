from collections.abc import Sequence
from typing import Final

import httpx
from pydantic import BaseModel

from ai_engine.core.errors import SpecialistError
from diagnosis_contract import DiseaseCandidate, EncodedPhoto, PlantIdEvidence, SpeciesCandidate

PLANT_ID_URL: Final = "https://plant.id/api/v3/identification"
DETAILS: Final = "common_names,description,treatment"
TOP_N: Final = 3


class _Evaluation(BaseModel):
    probability: float


class _SpeciesDetails(BaseModel):
    common_names: list[str] | None = None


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
    return PlantIdEvidence(
        is_plant_probability=result.is_plant.probability,
        is_healthy_probability=result.is_healthy.probability,
        species=[_species(s) for s in result.classification.suggestions[:TOP_N]],
        diseases=[_disease(d) for d in diseases[:TOP_N]],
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
