from collections.abc import AsyncGenerator
from contextlib import AsyncExitStack, asynccontextmanager

import structlog
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from ai_engine.clients.http import specialist_http
from ai_engine.contracts.errors import ErrorResponse
from ai_engine.core.errors import DiagnosisError
from ai_engine.entrypoints.http.deps import build_diagnosers
from ai_engine.entrypoints.http.routers import diagnoses, health
from ai_engine.jobs.assets import load_diagnose_prompt
from ai_engine.settings import get_settings

log = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
    settings = get_settings()
    log.info(
        "ai_engine.start",
        env=settings.env,
        release=settings.git_sha,
        llm=settings.llm_provider,
        llm_fallback=settings.llm_fallback,
        plant_id=settings.plant_id_api_key is not None,
        plantnet=settings.plantnet_api_key is not None,
        perenual=settings.perenual_api_key is not None,
    )
    async with AsyncExitStack() as stack:
        http = await stack.enter_async_context(specialist_http())
        app.state.diagnosers = await build_diagnosers(settings, http, load_diagnose_prompt(), stack)
        yield


async def _diagnosis_error(_request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, DiagnosisError)  # noqa: S101 (registered for this type only)
    log.warning("diagnosis.failed", code=exc.code)
    body = ErrorResponse(code=exc.code, message=exc.message)
    return JSONResponse(body.model_dump(), status_code=exc.status)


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
    app.add_exception_handler(DiagnosisError, _diagnosis_error)
    app.include_router(health.router)
    app.include_router(diagnoses.router)
    return app
