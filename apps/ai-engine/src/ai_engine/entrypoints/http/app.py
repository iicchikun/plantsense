from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI

from ai_engine.entrypoints.http.routers import health
from ai_engine.settings import get_settings

log = structlog.get_logger()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None]:
    settings = get_settings()
    log.info("ai_engine.start", env=settings.env, release=settings.git_sha)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    docs = settings.env != "production"
    app = FastAPI(
        title="ai-engine",
        version=settings.git_sha,
        lifespan=lifespan,
        docs_url="/docs" if docs else None,
        openapi_url="/openapi.json" if docs else None,
    )
    app.include_router(health.router)
    return app
