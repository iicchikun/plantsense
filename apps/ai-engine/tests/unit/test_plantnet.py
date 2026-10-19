import httpx
import pytest

from ai_engine.clients import plantnet
from ai_engine.core.errors import SpecialistError
from tests.conftest import JPEG, fixture_bytes


async def test_uploads_each_photo_as_multipart() -> None:
    seen: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, content=fixture_bytes("plantnet_response.json"))

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as http:
        evidence = await plantnet.identify(http, "key-2", [JPEG, JPEG])

    request = seen[0]
    assert request.url.params["api-key"] == "key-2"
    assert request.content.count(b'name="images"') == 2
    assert evidence.species[0].scientific_name == "Monstera deliciosa"
    assert evidence.species[0].common_names == ["Swiss cheese plant", "Ceriman"]
    assert evidence.species[1].common_names == []


async def test_no_match_is_an_empty_result() -> None:
    transport = httpx.MockTransport(lambda _req: httpx.Response(404, json={"message": "none"}))
    async with httpx.AsyncClient(transport=transport) as http:
        assert (await plantnet.identify(http, "key-2", [JPEG])).species == []


async def test_error_message_never_contains_the_key() -> None:
    transport = httpx.MockTransport(lambda _req: httpx.Response(500))
    async with httpx.AsyncClient(transport=transport) as http:
        with pytest.raises(SpecialistError) as raised:
            await plantnet.identify(http, "key-2", [JPEG])
    assert "key-2" not in str(raised.value)
