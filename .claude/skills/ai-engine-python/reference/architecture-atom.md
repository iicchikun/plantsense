# ATOM in the ai-engine: atomic layers and atomic changes

The backend version of Atomic Design is layering in the normal Python sense: small single-purpose modules composed upward. Do not name folders `atoms/` or `molecules/` here. Use the stack's own words.

```
contracts → core (pure helpers) → clients → jobs (composition) → entrypoints
```

## Keep the folder layout fixed

**Why:** When every file has one obvious home, a PR touches one layer, and review stays small.

```
apps/ai-engine/
  pyproject.toml          # uv.lock and .python-version live at the repo root
  prompts/                # versioned prompt files: diagnose.system.v1.md, v2.md, v3.md (current)
  src/ai_engine/
    settings.py           # Settings (AIE_*), get_settings()
    contracts/            # app-local models: errors.py ErrorResponse, health.py HealthResponse
    core/                 # pure: errors, photos, prompt, untrusted, cost, tokens
    clients/              # http.py, plant_id.py, plantnet.py, perenual.py, gemini.py, openai_compat.py, claude.py
    jobs/                 # assets.py (prompt loader), diagnose.py
    entrypoints/http/     # app.py, auth.py, deps.py, routers/{diagnoses,health}.py
  tests/                  # conftest.py, factories.py, fixtures/, unit/
```
The diagnosis models (`Diagnosis`, `DiagnoseRequest`, `DiagnoseResponse`, ...) come from the `diagnosis_contract` workspace package, which any layer may import.

## Import only downward

**Why:** Pure helpers and clients stay testable without HTTP running. A cycle means a unit is doing two jobs.

❌ Wrong
```python
# core/prompt.py
from ai_engine.clients.claude import MAX_TOKENS  # core reaching up
```

✅ Right (`apps/ai-engine/pyproject.toml`)
```toml
[tool.importlinter]
root_package = "ai_engine"

[[tool.importlinter.contracts]]
name = "ATOM layers"
type = "layers"
layers = [
  "ai_engine.entrypoints",
  "ai_engine.jobs",
  "ai_engine.clients",
  "ai_engine.core",
  "ai_engine.contracts",
]
```
```bash
uv run lint-imports   # part of pnpm --filter @repo/ai-engine lint
```

## Contracts: one pydantic model per payload, generated where a contract exists

**Why:** `packages/diagnosis-contract` is the source of truth for the request and result that apps/api and apps/web read. Hand-written copies drift away from it.

❌ Wrong
```python
return {"healthy": False, "issues": issues}  # hand-rolled result dict
```

✅ Right
```bash
# Zod → JSON Schema → packages/diagnosis-contract/py/src/diagnosis_contract/models.py
pnpm --filter @repo/diagnosis-contract codegen
```
```python
from diagnosis_contract import DiagnoseResponse, Diagnosis, SpecialistSources
return DiagnoseResponse(diagnosis=diagnosis, sources=sources)
```
- App-local wire models (`ErrorResponse`, `HealthResponse`) live in `contracts/` with `extra="forbid", frozen=True`.
- Vendor response models stay private (`_Response`, `_Species`) inside their client module, with only the fields we read.

## Core: pure, synchronous, no I/O

**Why:** Pure helpers are deterministic, run in microseconds, and need no mocks to test.

```python
# core/prompt.py
def render_evidence(sources: SpecialistSources) -> str:
    """The user turn text: specialist results fenced as data, then the task."""
    results = wrap_untrusted("specialist_results", sources.model_dump_json(indent=2))
    return f"{results}\n\nDiagnose the plant in the photos above."
```
Domain errors live here too: `SpecialistError` (safe message) and `DiagnosisError(code, status, message)`.

## Clients: one thin wrapper per external system

**Why:** Timeouts, auth and response mapping live in one place, and tests replace a single seam.

```python
# clients/plant_id.py
async def assess(
    http: httpx.AsyncClient, api_key: str, photos: Sequence[EncodedPhoto]
) -> PlantIdEvidence:
    """Species and health assessment in one Plant.id v3 call."""
```
- Clients are plain async functions that take the shared client and the key; `deps.py` binds them once (`functools.partial` for the specialists, a lambda per model provider's `reconcile`).
- `plantnet.identify(http, api_key, photos)`, `perenual.lookup(http, api_key, scientific_name)` (a species name, never photos) and `gemini.reconcile` / `openai_compat.reconcile` / `claude.reconcile(llm, *, model, system, photos, sources)` follow the same shape; the three model clients are interchangeable behind `Reconcile`.
- URLs are module constants (`PLANT_ID_URL`, `PLANTNET_URL`, `PERENUAL_URL`); keys come from settings.
- A vendor error becomes `SpecialistError(f"<Vendor> responded {status}")`: status only, never the URL or key.

## Jobs: compose, don't implement

**Why:** The job only wires clients and core helpers together. Logic that lives there is hard to unit test, so it moves to `core/` or a client's `to_evidence`.

```python
# jobs/diagnose.py
type Specialist[T] = Callable[[Sequence[EncodedPhoto]], Awaitable[T]]
type CareLookup = Callable[[str], Awaitable[PerenualCare | None]]

async def diagnose(
    photos: Sequence[EncodedPhoto],
    *,
    plant_id: Specialist[PlantIdEvidence] | None,  # None = no key, recorded as skipped
    plantnet: Specialist[PlantNetEvidence] | None,
    reconcile: Reconcile,
    care_lookup: CareLookup | None = None,
) -> DiagnoseResponse: ...
```
The job runs Plant.id and PlantNet in a `TaskGroup` (`_attempt` takes a zero-argument callable), picks the most confident top species (`best_species`, at least `MIN_SPECIES_PROBABILITY` 0.2) and looks it up in Perenual (`_care_outcome`), records each specialist as `ok`, `skipped` or `failed`, then calls `reconcile` (the configured model, wrapped by `with_fallback`), all inside `DIAGNOSE_BUDGET_S`. `with_fallback` lives in the job because it only composes two reconcilers.

## Entrypoints: build dependencies and start, nothing else

**Why:** The lifespan in `http/app.py` is the only place that reads settings and constructs clients, so tests can swap the graph with `dependency_overrides`.

```python
# entrypoints/http/app.py
def create_app() -> FastAPI:
    app = FastAPI(title="ai-engine", version=settings.git_sha, lifespan=lifespan, ...)
    app.add_exception_handler(DiagnosisError, _diagnosis_error)
    app.include_router(health.router)
    app.include_router(diagnoses.router)  # prefix /v1 and ServiceAuth set on the router
    return app
```
```bash
uv run uvicorn ai_engine.entrypoints.http.app:create_app --factory --port 8900
```
There is no module-level `app`; uvicorn calls the factory.

## Make every change atomic: one prompt, one client, or one job per PR

**Why:** A wrong diagnosis is hard to bisect. When each PR has one cause, each regression has one suspect.

Rules:
- One PR adds or changes one prompt, or one vendor client, or one job, or one dependency bump.
- A new plant API client ships with a unit test against `httpx.MockTransport` and a recorded response in `tests/fixtures/`; a new model client ships with a fake at its SDK seam (`test_gemini.py`, `test_openai_compat.py`).
- Every commit leaves `ruff`, `pyright`, `lint-imports` and `pytest` green.
- When the result shape changes, land the contract first (`packages/diagnosis-contract`), then the ai-engine, then apps/api and apps/web.
- A prompt change ships with before and after `eval` tables (and any new case) in the same PR; the CI eval gate is next.

```text
feat(ai-engine/clients): add PlantNet client
feat(ai-engine/clients): add Gemini diagnosis client
fix(ai-engine/clients): treat PlantNet 404 as no match
feat(ai-engine/prompts): diagnose.system v3 – use Perenual care facts
feat(ai-engine/jobs): run Plant.id and PlantNet in parallel in diagnose
feat(diagnosis-contract): add severity to Issue
chore(ai-engine/deps): bump anthropic 1.14 → 1.15
```

❌ Wrong
```text
feat: new diagnose prompt, PlantNet client, bump deps, fix parsing
```

## Sources
- https://github.com/seddonym/import-linter/blob/master/docs/contract_types/layers.md
- https://koxudaxi.github.io/datamodel-code-generator/
- https://docs.astral.sh/uv/concepts/projects/workspaces/
