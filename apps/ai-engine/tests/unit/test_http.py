import httpx
import pytest
from fastapi import Depends, FastAPI

from ai_engine.entrypoints.http.app import create_app
from ai_engine.entrypoints.http.auth import require_service_token
from ai_engine.settings import get_settings


def _client(app: FastAPI) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")


async def test_health_defaults_to_dev_release() -> None:
    async with _client(create_app()) as client:
        res = await client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "service": "ai-engine", "version": "dev"}


async def test_health_reports_the_git_sha(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("AIE_GIT_SHA", "1a2b3c4")
    get_settings.cache_clear()
    async with _client(create_app()) as client:
        res = await client.get("/health")
    assert res.json()["version"] == "1a2b3c4"


async def test_service_token_required() -> None:
    app = create_app()

    @app.get("/v1/ping", dependencies=[Depends(require_service_token)])
    async def ping() -> dict[str, str]:  # pyright: ignore[reportUnusedFunction]
        return {"pong": "ok"}

    async with _client(app) as client:
        assert (await client.get("/v1/ping")).status_code == 401
        bad = await client.get("/v1/ping", headers={"authorization": "Bearer nope"})
        assert bad.status_code == 401
        ok = await client.get("/v1/ping", headers={"authorization": "Bearer test-token"})
        assert ok.status_code == 200
