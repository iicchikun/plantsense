import asyncio
from collections.abc import Sequence
from typing import Final

import httpx
import structlog
from pydantic import BaseModel, Field, ValidationError

from ai_engine.core.errors import SpecialistError
from ai_engine.core.photos import photo_bytes
from diagnosis_contract import EncodedPhoto, PlantNetDisease, PlantNetEvidence, SpeciesCandidate

PLANTNET_URL: Final = "https://my-api.plantnet.org/v2/identify/all"
TOP_N: Final = 3
NO_MATCH: Final = 404
DISEASES_URL: Final = "https://my-api.plantnet.org/v2/diseases/identify"
# Wrong guesses on disease-free test photos reached 0.07, a correct one was only 0.098
MIN_DISEASE_SCORE: Final = 0.08

log = structlog.get_logger()


class _Species(BaseModel):
    scientific_name: str = Field(alias="scientificNameWithoutAuthor")
    common_names: list[str] = Field(default_factory=list[str], alias="commonNames")


class _Result(BaseModel):
    score: float
    species: _Species


class _Response(BaseModel):
    results: list[_Result]


class _Disease(BaseModel):
    # The name is an EPPO code; the description is the readable name
    name: str
    description: str | None = None
    score: float


class _DiseaseResponse(BaseModel):
    results: list[_Disease]


def to_species(body: bytes) -> list[SpeciesCandidate]:
    return [
        SpeciesCandidate(
            scientific_name=r.species.scientific_name,
            common_names=r.species.common_names,
            probability=r.score,
        )
        for r in _Response.model_validate_json(body).results[:TOP_N]
    ]


def to_diseases(body: bytes) -> list[PlantNetDisease]:
    return [
        PlantNetDisease(name=r.description or r.name, probability=r.score)
        for r in _DiseaseResponse.model_validate_json(body).results[:TOP_N]
        if r.score >= MIN_DISEASE_SCORE
    ]


async def _post(
    http: httpx.AsyncClient, url: str, api_key: str, photos: Sequence[EncodedPhoto]
) -> bytes | None:
    """The body, or None when nothing matched, which PlantNet reports as a 404."""
    files = [
        ("images", (f"photo-{i}", photo_bytes(p), p.media_type.value))
        for i, p in enumerate(photos, start=1)
    ]
    # The key travels in the query string, so errors never echo the URL
    res = await http.post(url, params={"api-key": api_key, "lang": "en"}, files=files)
    if res.status_code == NO_MATCH:
        return None
    if res.is_error:
        raise SpecialistError(f"PlantNet responded {res.status_code}")
    return res.content


async def _diseases(
    http: httpx.AsyncClient, api_key: str, photos: Sequence[EncodedPhoto]
) -> list[PlantNetDisease] | None:
    """A failed disease lookup must not cost us the species, so it becomes None."""
    try:
        body = await _post(http, DISEASES_URL, api_key, photos)
        return to_diseases(body) if body else []
    except (SpecialistError, httpx.HTTPError, ValidationError) as e:
        log.warning("plantnet.diseases_failed", error=type(e).__name__)
        return None


async def assess(
    http: httpx.AsyncClient, api_key: str, photos: Sequence[EncodedPhoto]
) -> PlantNetEvidence:
    """Species and diseases in parallel; each uses one of the 500 free daily requests."""
    looking_up_diseases = asyncio.create_task(_diseases(http, api_key, photos))
    try:
        body = await _post(http, PLANTNET_URL, api_key, photos)
        diseases = await looking_up_diseases
    finally:
        # Does nothing once it has finished; stops it when the species call failed
        looking_up_diseases.cancel()
    return PlantNetEvidence(species=to_species(body) if body else [], diseases=diseases)
