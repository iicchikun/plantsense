from fastapi import APIRouter

from ai_engine.contracts.health import HealthResponse
from ai_engine.settings import get_settings

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(status="ok", service="ai-engine", version=get_settings().git_sha)
