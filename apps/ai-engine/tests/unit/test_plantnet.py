import httpx
import pytest

from ai_engine.clients import plantnet
from ai_engine.core.errors import SpecialistError
from diagnosis_contract import PlantNetEvidence
from tests.conftest import JPEG, fixture_bytes

SPECIES = httpx.Response(200, content=fixture_bytes("plantnet_response.json"))
DISEASES = httpx.Response(200, content=fixture_bytes("plantnet_diseases_response.json"))


async def assess(
    species: httpx.Response | Exception,
    diseases: httpx.Response | Exception,
    seen: list[httpx.Request] | None = None,
) -> PlantNetEvidence:
    def handle(request: httpx.Request) -> httpx.Response:
        if seen is not None:
            seen.append(request)
        answer = diseases if "diseases" in request.url.path else species
        if isinstance(answer, Exception):
            raise answer
        return answer

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as http:
        return await plantnet.assess(http, "key-2", [JPEG, JPEG])


async def test_asks_for_species_and_diseases_with_every_photo() -> None:
    seen: list[httpx.Request] = []
    evidence = await assess(SPECIES, DISEASES, seen)

    assert {str(r.url.copy_with(query=None)) for r in seen} == {
        plantnet.PLANTNET_URL,
        plantnet.DISEASES_URL,
    }
    for request in seen:
        assert request.url.params["api-key"] == "key-2"
        assert request.content.count(b'name="images"') == 2
    assert evidence.species[0].scientific_name == "Monstera deliciosa"
    assert evidence.species[0].common_names == ["Swiss cheese plant", "Ceriman"]
    assert evidence.species[1].common_names == []


async def test_names_likely_diseases_and_drops_weak_guesses() -> None:
    evidence = await assess(SPECIES, DISEASES)
    assert evidence.diseases is not None
    # The code stands in when there is no readable name
    assert [(d.name, d.probability) for d in evidence.diseases] == [
        ("Phytophthora infestans", 0.47),
        ("ALTESO", 0.12),
    ]


async def test_no_match_is_an_empty_result() -> None:
    nothing = httpx.Response(404, json={"message": "none"})
    evidence = await assess(nothing, nothing)
    assert (evidence.species, evidence.diseases) == ([], [])


@pytest.mark.parametrize(
    "failure",
    [
        httpx.Response(429),
        httpx.Response(200, json={"unexpected": True}),
        httpx.ReadTimeout("slow"),
    ],
)
async def test_a_failed_disease_lookup_keeps_the_species(
    failure: httpx.Response | Exception,
) -> None:
    evidence = await assess(SPECIES, failure)
    assert evidence.species
    assert evidence.diseases is None


async def test_a_failed_species_lookup_raises_without_the_key() -> None:
    with pytest.raises(SpecialistError, match=r"^PlantNet responded 500$") as raised:
        await assess(httpx.Response(500), DISEASES)
    assert "key-2" not in str(raised.value)
