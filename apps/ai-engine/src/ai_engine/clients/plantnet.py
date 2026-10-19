from collections.abc import Sequence
from typing import Final

import httpx
from pydantic import BaseModel, Field

from ai_engine.core.errors import SpecialistError
from ai_engine.core.photos import photo_bytes
from diagnosis_contract import EncodedPhoto, PlantNetEvidence, SpeciesCandidate

PLANTNET_URL: Final = "https://my-api.plantnet.org/v2/identify/all"
TOP_N: Final = 3
NO_MATCH: Final = 404


class _Species(BaseModel):
    scientific_name: str = Field(alias="scientificNameWithoutAuthor")
    common_names: list[str] = Field(default_factory=list[str], alias="commonNames")


class _Result(BaseModel):
    score: float
    species: _Species


class _Response(BaseModel):
    results: list[_Result]


def to_evidence(body: bytes) -> PlantNetEvidence:
    results = _Response.model_validate_json(body).results[:TOP_N]
    return PlantNetEvidence(
        species=[
            SpeciesCandidate(
                scientific_name=r.species.scientific_name,
                common_names=r.species.common_names,
                probability=r.score,
            )
            for r in results
        ]
    )


async def identify(
    http: httpx.AsyncClient, api_key: str, photos: Sequence[EncodedPhoto]
) -> PlantNetEvidence:
    """Species identification; PlantNet answers 404 when nothing matches."""
    files = [
        ("images", (f"photo-{i}", photo_bytes(p), p.media_type.value))
        for i, p in enumerate(photos, start=1)
    ]
    # The key travels in the query string, so errors never echo the URL
    res = await http.post(PLANTNET_URL, params={"api-key": api_key, "lang": "en"}, files=files)
    if res.status_code == NO_MATCH:
        return PlantNetEvidence(species=[])
    if res.is_error:
        raise SpecialistError(f"PlantNet responded {res.status_code}")
    return to_evidence(res.content)
