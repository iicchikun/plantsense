import httpx
import pytest

from ai_engine.clients import perenual
from ai_engine.core.errors import SpecialistError
from tests.conftest import fixture_bytes


def _http(handle: httpx.MockTransport) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=handle)


def _routes(request: httpx.Request) -> httpx.Response:
    if request.url.path.endswith("/species-list"):
        return httpx.Response(200, content=fixture_bytes("perenual_species_list.json"))
    return httpx.Response(200, content=fixture_bytes("perenual_details.json"))


async def test_finds_the_exact_species_in_the_free_range_and_maps_care() -> None:
    seen: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return _routes(request)

    async with _http(httpx.MockTransport(handle)) as http:
        care = await perenual.lookup(http, "key-3", "Monstera deliciosa Liebm.")

    assert seen[0].url.params["q"] == "monstera deliciosa"
    assert seen[1].url.path.endswith("/species/details/2193")
    assert care is not None
    assert (care.species_id, care.common_name) == (2193, "Swiss cheese plant")
    assert care.watering_interval == "7-10 days"
    assert care.indoor is True


async def test_paid_only_fields_become_unknown_not_errors() -> None:
    async with _http(httpx.MockTransport(_routes)) as http:
        care = await perenual.lookup(http, "key-3", "Monstera deliciosa")
    assert care is not None
    assert care.sunlight == ["part shade"]
    assert care.poisonous_to_pets is None
    assert care.poisonous_to_humans is True
    assert care.description is None


async def test_a_species_only_on_paid_plans_is_not_covered() -> None:
    async with _http(httpx.MockTransport(_routes)) as http:
        assert await perenual.lookup(http, "key-3", "Monstera adansonii") is None


async def test_errors_carry_only_the_status() -> None:
    transport = httpx.MockTransport(lambda _req: httpx.Response(429))
    async with _http(transport) as http:
        with pytest.raises(SpecialistError, match=r"^Perenual responded 429$") as raised:
            await perenual.lookup(http, "key-3", "Monstera deliciosa")
    assert "key-3" not in str(raised.value)
