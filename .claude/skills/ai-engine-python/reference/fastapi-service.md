# FastAPI service (the diagnose job)

Pin `fastapi==0.143.1`. FastAPI is still 0.x, and minor releases do break things:
- 0.126 dropped Pydantic v1.
- 0.129 dropped Python 3.9.
- 0.132 made JSON `Content-Type` checking strict.
- 0.137 changed router internals.
- 0.143 made the automatic OpenTelemetry exporter opt-in.

The service has two routes: `GET /health` and `POST /v1/diagnoses` (JSON `DiagnoseRequest` in, `DiagnoseResponse` out). It runs on port 8900.

## Build shared clients in lifespan, not at import time or per request

**Why:** One pooled HTTP client for the specialists and one client per configured model provider per process. They close cleanly on shutdown, and tests can swap them.

❌ Wrong
```python
llm = genai.Client()  # module import side effect

@app.on_event("startup")  # legacy API
async def start() -> None: ...
```

✅ Right
```python
# entrypoints/http/app.py
@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
    settings = get_settings()
    log.info("ai_engine.start", env=settings.env, release=settings.git_sha, llm=settings.llm_provider, ...)
    async with AsyncExitStack() as stack:
        http = await stack.enter_async_context(specialist_http())
        app.state.diagnosers = await build_diagnosers(settings, http, load_diagnose_prompt(), stack)
        yield
```
`build_diagnosers` opens only the chosen provider's client (and the fallback's) on the stack; see [llm-providers.md](llm-providers.md).
`create_app()` is a factory; there is no module-level `app`. Start it with `uvicorn ai_engine.entrypoints.http.app:create_app --factory`.

## Inject dependencies with Annotated aliases

**Why:** Routes declare what they need. Tests override a single provider with `app.dependency_overrides`.

```python
# entrypoints/http/deps.py
@dataclass(frozen=True, slots=True)
class Diagnosers:
    plant_id: Specialist[PlantIdEvidence] | None  # None while AIE_PLANT_ID_API_KEY is unset
    plantnet: Specialist[PlantNetEvidence] | None
    reconcile: Reconcile
    care_lookup: CareLookup | None = None  # Perenual; None while AIE_PERENUAL_API_KEY is unset

def get_diagnosers(request: Request) -> Diagnosers:
    diagnosers: Diagnosers = request.app.state.diagnosers
    return diagnosers

DiagnosersDep = Annotated[Diagnosers, Depends(get_diagnosers)]
```
`build_diagnosers` binds the shared clients and keys (`functools.partial` for Plant.id, PlantNet and Perenual's `lookup`, a lambda per provider's `reconcile`, composed with `with_fallback`), so the job only sees photo-in, evidence-out callables plus a name-in, care-out `care_lookup`.

## One router per domain, thin handlers

**Why:** Each handler is a few lines that take a validated body, call one job, and return a model. Logic lives in `jobs/`, where it can be tested without HTTP.

```text
entrypoints/http/routers/diagnoses.py  -> jobs/diagnose.py
entrypoints/http/routers/health.py     -> no job, returns HealthResponse
```
```python
router = APIRouter(prefix="/v1", tags=["diagnoses"], dependencies=[ServiceAuth])
```

## Declare request and response models for every route

**Why:** `apps/api` validates the reply with the `DiagnoseResponse` Zod schema. An untyped route drifts from it silently.

❌ Wrong
```python
@router.post("/diagnoses")
async def create_diagnosis(request: Request) -> dict: ...
```

✅ Right
```python
@router.post(
    "/diagnoses",
    response_model=DiagnoseResponse,
    responses={code: {"model": ErrorResponse} for code in (422, 502, 503, 504)},
)
async def create_diagnosis(body: DiagnoseRequest, diagnosers: DiagnosersDep) -> DiagnoseResponse:
    return await diagnose(body.images, plant_id=diagnosers.plant_id, plantnet=diagnosers.plantnet,
                          reconcile=diagnosers.reconcile, care_lookup=diagnosers.care_lookup)
```

## Validate the request with the generated DiagnoseRequest

**Why:** `apps/api` is the upload edge. It checks size (`MAX_PHOTO_BYTES`, 4 MB) and magic bytes, then base64-encodes. The ai-engine still refuses anything outside the contract before paying for a vendor call.

- `DiagnoseRequest` allows 1 to 3 `EncodedPhoto`s (`MAX_PHOTOS`), `media_type` `image/jpeg` or `image/png`, `extra="forbid"`. FastAPI answers 422 for anything else (its own `{"detail": [...]}` body, which apps/api maps to 502 `diagnosis_failed`).
- The generated pydantic model does not check that `data` is valid base64; only the Zod side does.
- Photos arrive as base64 JSON, never as multipart. The ai-engine has no `UploadFile` route and no `python-multipart` dependency.
- Decode with `core.photos.photo_bytes` only for a vendor that wants raw bytes (PlantNet multipart).

## Authenticate api → ai-engine with a service token, compared in constant time

**Why:** The ai-engine has no user sessions. Only `apps/api` may call it, and `apps/api` stays the public edge (rate limits, validation, errors).

❌ Wrong
```python
if request.headers.get("x-token") == settings.token: ...
```

✅ Right
```python
# entrypoints/http/auth.py
_bearer = HTTPBearer(auto_error=False)

def require_service_token(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    expected = settings.service_token.get_secret_value()
    if creds is None or not token_matches(creds.credentials, expected):  # hmac.compare_digest
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid service token")

ServiceAuth = Depends(require_service_token)
```
`AIE_SERVICE_TOKEN` holds the same value as `AI_ENGINE_TOKEN` in apps/api.

## Map domain errors to HTTP in one handler

**Why:** `apps/api` gets stable error codes to pass through as problem+json, and stack traces stay out of the response.

```python
async def _diagnosis_error(_request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, DiagnosisError)  # noqa: S101 (registered for this type only)
    log.warning("diagnosis.failed", code=exc.code)
    body = ErrorResponse(code=exc.code, message=exc.message)
    return JSONResponse(body.model_dump(), status_code=exc.status)

app.add_exception_handler(DiagnosisError, _diagnosis_error)
```
| code | status | raised by |
|---|---|---|
| `llm_refused` | 422 | the model refused or blocked the answer |
| `llm_truncated` | 502 | the answer hit the output limit |
| `llm_unparseable` | 502 | the answer failed `Diagnosis` validation |
| `llm_rate_limited` | 503 | the provider returned 429 (fallback-eligible) |
| `llm_unavailable` | 503 | the provider returned 5xx (fallback-eligible) |
| `llm_timeout` | 504 | the provider call timed out (fallback-eligible) |
| `diagnosis_timeout` | 504 | the 90 s job budget |

Per-SDK mapping for Gemini, OpenAI-compatible and Claude: [llm-providers.md](llm-providers.md).

apps/api passes `{code, message}` through for 422, 502, 503 and 504; any other status or body becomes 502 `diagnosis_failed`. Specialist failures are never errors: they are recorded as `failed` in `sources`.

## Give every job a wall-clock budget

**Why:** SDK retries and the fallback multiply the timeout: Claude's 60 s timeout with `max_retries=2`, then a 45 s fallback, could run for minutes.

```python
DIAGNOSE_BUDGET_S: Final = 90.0

async with asyncio.timeout(DIAGNOSE_BUDGET_S):
    ...
except TimeoutError as e:
    raise DiagnosisError("diagnosis_timeout", 504, "The diagnosis took too long") from e
```
Keep apps/api's `AI_ENGINE_TIMEOUT_MS` (100_000) above the ai-engine budget, never below.

## Use BackgroundTasks only for small fire-and-forget work

**Why:** BackgroundTasks run in the same process after the response is sent. They are lost on deploy and never retried.

❌ Wrong
```python
tasks.add_task(rediagnose_with_opus, photos)  # slow, costly, lost on deploy
```

✅ Right
```python
tasks.add_task(log.info, "diagnose.served", photo_count=len(photos))  # small, safe to lose
```
The diagnosis runs inside the request. Work that must outlive a request needs a durable queue, which v1 does not have.

## Send JSON with a correct Content-Type

**Why:** Since 0.132, FastAPI rejects JSON bodies that arrive without a valid JSON `Content-Type`. apps/api sends `content-type: application/json`; fix a client that doesn't instead of turning the check off.

```python
# Only for a legacy client you cannot fix
app = FastAPI(lifespan=lifespan, strict_content_type=False)
```

## Configure OpenTelemetry explicitly (phase 2)

**Why:** Since 0.143, FastAPI no longer sets up exporters from `OTEL_*` variables unless you opt in. Tracing is not set up in v1; PLAN.md lists OpenTelemetry as later.

```python
# Later: our own TracerProvider, passed in rather than auto-configured
app = FastAPI(lifespan=lifespan, telemetry={"auto_configure": False, "tracer_provider": provider})
```

## Test with dependency overrides and an async client

```python
def _app(reconcile: Reconcile) -> FastAPI:
    app = create_app()
    app.dependency_overrides[get_diagnosers] = lambda: Diagnosers(
        plant_id=None, plantnet=None, reconcile=reconcile
    )
    return app

async def test_rejects_more_than_three_photos(client: httpx.AsyncClient) -> None:
    body = {"images": BODY["images"] * 4}
    assert (await client.post("/v1/diagnoses", json=body, headers=AUTH)).status_code == 422
```
The client is `httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")`. ASGITransport does not run the lifespan, so no real vendor client is built. Use `TestClient` only for sync tests.

## Sources
- https://fastapi.tiangolo.com/release-notes/
- https://github.com/fastapi/fastapi/blob/master/docs/en/docs/release-notes.md
- https://fastapi.tiangolo.com/advanced/events/
- https://fastapi.tiangolo.com/tutorial/dependencies/
- https://fastapi.tiangolo.com/tutorial/bigger-applications/
- https://fastapi.tiangolo.com/tutorial/background-tasks/
- https://fastapi.tiangolo.com/advanced/strict-content-type/
- https://fastapi.tiangolo.com/advanced/testing-dependencies/
- https://pypi.org/project/fastapi/ (0.143.1, 2026-10-14)
