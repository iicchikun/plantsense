import httpx

SPECIALIST_TIMEOUT_S = 20.0


def specialist_http() -> httpx.AsyncClient:
    """Shared client for Plant.id and PlantNet; built once in the app lifespan."""
    return httpx.AsyncClient(
        timeout=httpx.Timeout(SPECIALIST_TIMEOUT_S, connect=3.0),
        headers={"accept": "application/json"},
    )
