from collections.abc import AsyncIterator, Sequence

import httpx
import pytest
from fastapi import FastAPI

from ai_engine.core.errors import DiagnosisError
from ai_engine.entrypoints.http.app import create_app
from ai_engine.entrypoints.http.deps import Diagnosers, get_diagnosers
from diagnosis_contract import Diagnosis, EncodedPhoto, SpecialistSources
from tests.conftest import JPEG
from tests.factories import diagnosis

AUTH = {"authorization": "Bearer test-token"}
BODY = {"images": [JPEG.model_dump(mode="json")]}


async def _ok(_photos: Sequence[EncodedPhoto], _sources: SpecialistSources) -> Diagnosis:
    return diagnosis()


async def _refused(_photos: Sequence[EncodedPhoto], _sources: SpecialistSources) -> Diagnosis:
    raise DiagnosisError("llm_refused", 422, "These photos could not be analysed")


def _app(reconcile: object) -> FastAPI:
    app = create_app()
    app.dependency_overrides[get_diagnosers] = lambda: Diagnosers(
        plant_id=None,
        plantnet=None,
        reconcile=reconcile,  # pyright: ignore[reportArgumentType]
    )
    return app


@pytest.fixture
async def client() -> AsyncIterator[httpx.AsyncClient]:
    transport = httpx.ASGITransport(app=_app(_ok))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


async def test_requires_the_service_token(client: httpx.AsyncClient) -> None:
    assert (await client.post("/v1/diagnoses", json=BODY)).status_code == 401


async def test_returns_the_diagnosis_and_sources(client: httpx.AsyncClient) -> None:
    res = await client.post("/v1/diagnoses", json=BODY, headers=AUTH)
    assert res.status_code == 200
    body = res.json()
    assert body["diagnosis"]["health"] == "healthy"
    assert body["sources"]["plant_id"] == {"status": "skipped", "reason": "No API key configured"}


async def test_rejects_more_than_three_photos(client: httpx.AsyncClient) -> None:
    body = {"images": BODY["images"] * 4}
    assert (await client.post("/v1/diagnoses", json=body, headers=AUTH)).status_code == 422


async def test_maps_diagnosis_errors_to_a_safe_body() -> None:
    transport = httpx.ASGITransport(app=_app(_refused))
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
        res = await c.post("/v1/diagnoses", json=BODY, headers=AUTH)
    assert res.status_code == 422
    assert res.json() == {"code": "llm_refused", "message": "These photos could not be analysed"}
