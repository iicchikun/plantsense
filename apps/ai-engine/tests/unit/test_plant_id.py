import json

import httpx
import pytest

from ai_engine.clients import plant_id
from ai_engine.core.errors import SpecialistError
from tests.conftest import JPEG, fixture_bytes


def _http(handler: httpx.MockTransport) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=handler)


async def test_sends_photos_with_health_assessment() -> None:
    seen: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, content=fixture_bytes("plant_id_response.json"))

    async with _http(httpx.MockTransport(handle)) as http:
        await plant_id.assess(http, "key-1", [JPEG])

    request = seen[0]
    assert request.headers["api-key"] == "key-1"
    assert request.url.params["details"] == plant_id.DETAILS
    assert json.loads(request.content) == {
        "images": [JPEG.data],
        "health": "all",
        "similar_images": False,
    }


def test_maps_top_species_and_drops_redundant_diseases() -> None:
    evidence = plant_id.to_evidence(fixture_bytes("plant_id_response.json"))
    assert evidence.is_plant_probability == 0.98
    assert evidence.is_healthy_probability == 0.12
    assert [s.scientific_name for s in evidence.species] == [
        "Monstera deliciosa",
        "Monstera adansonii",
        "Philodendron bipinnatifidum",
    ]
    assert evidence.species[0].common_names == ["Swiss cheese plant"]
    assert [d.name for d in evidence.diseases] == ["water excess or uneven watering", "fungi"]
    assert evidence.diseases[0].treatment == {"prevention": ["Water only when the top soil is dry"]}


async def test_error_status_raises_without_leaking_the_request() -> None:
    transport = httpx.MockTransport(lambda _req: httpx.Response(401, json={"error": "bad key"}))
    async with _http(transport) as http:
        with pytest.raises(SpecialistError, match=r"^Plant\.id responded 401$"):
            await plant_id.assess(http, "key-1", [JPEG])


def test_maps_care_notes_for_the_top_species() -> None:
    care = plant_id.to_evidence(fixture_bytes("plant_id_response.json")).care
    assert care is not None
    assert care.wiki_url == "https://en.wikipedia.org/wiki/Monstera_deliciosa"
    assert care.watering is not None
    assert (care.watering.min, care.watering.max) == (2, 2)
    assert care.toxicity == "Mildly toxic to cats and dogs if chewed."
    assert care.propagation_methods == ["cuttings", "air layering"]


def test_drops_a_watering_range_off_the_1_to_3_scale() -> None:
    body = json.loads(fixture_bytes("plant_id_response.json"))
    suggestions = body["result"]["classification"]["suggestions"]
    suggestions[0]["details"]["watering"] = {"min": 0, "max": 5}
    care = plant_id.to_evidence(json.dumps(body).encode()).care
    assert care is not None
    assert care.watering is None
