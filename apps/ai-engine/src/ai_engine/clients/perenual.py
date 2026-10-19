from typing import Annotated, Final

import httpx
from pydantic import BaseModel, BeforeValidator, Field

from ai_engine.core.errors import SpecialistError
from diagnosis_contract import PerenualCare

PERENUAL_URL: Final = "https://perenual.com/api/v2"
# The free plan only serves species 1-3000; higher ids come back as upgrade notices
FREE_PLAN_MAX_ID: Final = 3000
LOCKED_PREFIX: Final = "Upgrade Plans"


def _unlocked(value: object) -> object:
    return None if isinstance(value, str) and value.startswith(LOCKED_PREFIX) else value


def _flag(value: object) -> bool | None:
    # Perenual sends booleans or 0/1; anything else (an upgrade notice) means unknown
    return bool(value) if isinstance(value, bool | int) else None


Text = Annotated[str | None, BeforeValidator(_unlocked)]
Flag = Annotated[bool | None, BeforeValidator(_flag)]


class _Hit(BaseModel):
    id: int
    scientific_name: list[str] = Field(default_factory=list[str])


class _SpeciesList(BaseModel):
    data: list[_Hit]


class _Benchmark(BaseModel):
    value: Text = None
    unit: Text = None


class _Details(BaseModel):
    id: int
    common_name: Text = None
    scientific_name: list[str] = Field(default_factory=list[str])
    watering: Text = None
    watering_general_benchmark: _Benchmark | None = None
    sunlight: list[str] | None = None
    care_level: Text = None
    indoor: Flag = None
    poisonous_to_pets: Flag = None
    poisonous_to_humans: Flag = None
    description: Text = None


def binomial(name: str) -> str:
    """Genus and species only, so 'Monstera deliciosa Liebm.' matches 'Monstera deliciosa'."""
    return " ".join(name.lower().split()[:2])


def pick(hits: list[_Hit], scientific_name: str) -> _Hit | None:
    wanted = binomial(scientific_name)
    return next(
        (
            hit
            for hit in hits
            if hit.id <= FREE_PLAN_MAX_ID
            and any(binomial(n) == wanted for n in hit.scientific_name)
        ),
        None,
    )


def to_care(body: bytes) -> PerenualCare:
    d = _Details.model_validate_json(body)
    bench = d.watering_general_benchmark
    # Perenual wraps the range in literal quotes, e.g. "\"7-10\""
    value = bench.value.strip('"') if bench and bench.value else None
    interval = f"{value} {bench.unit or ''}".strip() if bench and value else None
    return PerenualCare(
        species_id=d.id,
        common_name=d.common_name or (d.scientific_name[0] if d.scientific_name else ""),
        scientific_name=d.scientific_name[0] if d.scientific_name else "",
        watering=d.watering,
        watering_interval=interval,
        sunlight=[s for s in (d.sunlight or []) if not s.startswith(LOCKED_PREFIX)],
        care_level=d.care_level,
        indoor=d.indoor,
        poisonous_to_pets=d.poisonous_to_pets,
        poisonous_to_humans=d.poisonous_to_humans,
        description=d.description,
    )


async def _get(http: httpx.AsyncClient, path: str, params: dict[str, str]) -> bytes:
    # The key travels in the query string, so errors never echo the URL
    res = await http.get(f"{PERENUAL_URL}{path}", params=params)
    if res.is_error:
        raise SpecialistError(f"Perenual responded {res.status_code}")
    return res.content


async def lookup(
    http: httpx.AsyncClient, api_key: str, scientific_name: str
) -> PerenualCare | None:
    """Care facts for a species name; None when the free plan does not cover it."""
    found = _SpeciesList.model_validate_json(
        await _get(http, "/species-list", {"key": api_key, "q": binomial(scientific_name)})
    )
    hit = pick(found.data, scientific_name)
    if hit is None:
        return None
    return to_care(await _get(http, f"/species/details/{hit.id}", {"key": api_key}))
