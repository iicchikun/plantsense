# Project setup: Python, uv, ruff, pyright, settings, logging, async

Versions checked on PyPI on 2026-10-15. Bump them in their own PR, never mixed with feature work.

| Tool / lib | Pin | Note |
|---|---|---|
| Python | `3.14` | 3.15 (out 2026-10-09) waits until every dependency declares support, in its own PR |
| uv | `0.13.x` | root `pyproject.toml` enforces `required-version = ">=0.13,<0.14"` |
| ruff | `==0.17.0` | exact pin: 0.16 jumped from 59 to 413 default rules |
| pyright | `==1.1.414` | strict mode in CI |
| pydantic / pydantic-settings | `~=2.14` / `~=2.16` | pydantic-settings needs Python 3.11+ |
| structlog | `~=26.1` | default renderer today; see logging below |
| anthropic / google-genai / openai | `>=1.14,<2` / `>=2.31,<3` / `>=3.35,<4` | one SDK per diagnosis provider; see llm-providers.md |

## Pin Python 3.14 in one place

**Why:** The FastAPI app and the generated `diagnosis_contract` package share one interpreter, and a second version source drifts.

❌ Wrong
```toml
requires-python = ">=3.10"
```

✅ Right
```toml
# apps/ai-engine/pyproject.toml
[project]
name = "ai-engine"
requires-python = ">=3.14,<3.15"
```
```text
# .python-version (repo root, shared by the uv workspace)
3.14
```

## Manage everything with uv and commit uv.lock

**Why:** One lockfile gives the same dependency versions on laptops, in CI and in the container.

❌ Wrong
```bash
pip install -r requirements.txt
uv sync            # in CI: quietly rewrites a stale lockfile
```

✅ Right
```bash
uv add --package ai-engine "fastapi==0.143.1" "anthropic>=1.14,<2" "google-genai>=2.31,<3" "openai>=3.35,<4" "httpx~=0.28"
uv sync --locked --all-packages      # CI: fails if uv.lock is out of date
pnpm --filter @repo/ai-engine test   # = uv run pytest -q
```
Dev tools (ruff, pyright, pytest, pytest-asyncio, import-linter) live in the root `dev` dependency group, not in the app.

## Join the root uv workspace; never make apps/ai-engine its own workspace root
**Why:** The repo root is a virtual uv workspace (see `monorepo-workflow`) so ai-engine and the generated `diagnosis-contract` models share one `uv.lock`.
❌ Wrong
```toml
# apps/ai-engine/pyproject.toml
[tool.uv.workspace]
members = ["packages/*"]
```
✅ Right
```toml
# pyproject.toml at the repo root (no [project] table)
[tool.uv.workspace]
members = ["apps/ai-engine", "packages/diagnosis-contract/py"]
# apps/ai-engine/pyproject.toml
[tool.uv.sources]
diagnosis-contract = { workspace = true }
```
```bash
uv sync --locked --all-packages      # from the repo root
uv run --package ai-engine pytest
```
Ruff is configured once in the root `pyproject.toml`; ai-engine only adds pyright, pytest and import-linter settings.

## Select ruff rules explicitly and pin ruff exactly

**Why:** Ruff 0.16 turned on 413 default rules, and 0.17 changed the defaults again. An explicit `select` keeps CI stable between upgrades.

❌ Wrong
```toml
[tool.ruff]
# no select, no pin: the next release can turn CI red
```

✅ Right (root `pyproject.toml`)
```toml
[tool.ruff]
target-version = "py314"
line-length = 100

[tool.ruff.lint]
select = [
  "E", "F", "W", "I", "UP", "B", "SIM", "RUF",
  "ASYNC", "BLE", "TRY", "S", "DTZ", "T20", "PT", "N", "PL", "ANN", "TID",
]
ignore = ["PLR0913", "TRY003"]

[tool.ruff.lint.per-file-ignores]
"**/tests/**" = ["S101", "ANN", "PLR2004"]

[tool.ruff.lint.isort]
known-first-party = ["ai_engine", "diagnosis_contract"]

[tool.ruff.lint.extend-per-file-ignores]
"packages/diagnosis-contract/py/src/diagnosis_contract/models.py" = ["ALL"]  # generated
```
```bash
pnpm --filter @repo/ai-engine lint   # ruff check + ruff format --check + lint-imports
```

## Type-check in strict mode with pyright

**Why:** Photos, vendor responses and LLM outputs cross process boundaries, so type errors there show up as wrong diagnoses.

```toml
[tool.pyright]
pythonVersion = "3.14"
typeCheckingMode = "strict"
include = ["src", "tests"]
reportMissingTypeStubs = false
venvPath = "../.."
venv = ".venv"
```
Astral's `ty` is still 0.0.x beta. You can use it in your editor, but CI gates on pyright (`pnpm --filter @repo/ai-engine typecheck`).

## Model every boundary with pydantic v2

**Why:** The request from apps/api, Plant.id, PlantNet and Perenual responses and LLM JSON are untrusted until they have been validated.

❌ Wrong
```python
top = res.json()["result"]["classification"]["suggestions"][0]["name"]  # KeyError on a format change
```

✅ Right
```python
# clients/plant_id.py: private models with only the fields we read
class _Response(BaseModel):
    result: _Result

result = _Response.model_validate_json(body).result
```
The request body is the generated `DiagnoseRequest` (1 to `MAX_PHOTOS` = 3 `EncodedPhoto`s, JPEG or PNG). A vendor `ValidationError` becomes a `failed` specialist, never a 500.

## Load config once with pydantic-settings

**Why:** A missing secret should crash the app at startup, not halfway through a diagnosis.

❌ Wrong
```python
key = os.getenv("GEMINI_API_KEY", "")
```

✅ Right
```python
# settings.py
class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="AIE_", env_file=".env", env_ignore_empty=True, extra="ignore"
    )
    env: Literal["development", "test", "production"] = "development"
    git_sha: str = "dev"
    service_token: SecretStr
    llm_provider: LlmProvider = "gemini"  # or "openai_compatible", "claude"
    llm_fallback: LlmProvider | None = None
    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-flash-lite-latest"
    openai_compat_base_url: str = "https://api.groq.com/openai/v1"
    openai_compat_api_key: SecretStr | None = None
    openai_compat_model: str = "qwen/qwen3.8-27b"
    anthropic_api_key: SecretStr | None = None
    claude_model: str = "claude-sonnet-5-5"
    plant_id_api_key: SecretStr | None = None  # specialist skipped while unset
    plantnet_api_key: SecretStr | None = None
    perenual_api_key: SecretStr | None = None  # care facts by species name; free plan 100 requests/day
    # _llm_keys_present (model_validator): refuses to start when a chosen provider has no key

@lru_cache
def get_settings() -> Settings:
    return Settings()  # pyright: ignore[reportCallIssue]
```
- Env vars: `AIE_ENV`, `AIE_GIT_SHA`, `AIE_SERVICE_TOKEN`, `AIE_LLM_PROVIDER`, `AIE_LLM_FALLBACK`, `AIE_GEMINI_API_KEY`, `AIE_GEMINI_MODEL`, `AIE_OPENAI_COMPAT_API_KEY`, `AIE_OPENAI_COMPAT_BASE_URL`, `AIE_OPENAI_COMPAT_MODEL`, `AIE_ANTHROPIC_API_KEY`, `AIE_CLAUDE_MODEL`, `AIE_PLANT_ID_API_KEY`, `AIE_PLANTNET_API_KEY`, `AIE_PERENUAL_API_KEY`. Document each in `.env.example`. `AIE_DIAGNOSE_MODEL` is gone.
- Only the keys of the chosen provider and fallback are required; the validator names the provider whose key is missing.
- `env_ignore_empty=True` makes the blank lines copied from `.env.example` fall back to defaults.
- Plant API URLs, timeouts and budgets are module constants (`PLANT_ID_URL`, `PERENUAL_URL`, `FREE_PLAN_MAX_ID`, `SPECIALIST_TIMEOUT_S`, `DIAGNOSE_BUDGET_S`, `MIN_SPECIES_PROBABILITY`), not settings.

## Never block the event loop

**Why:** One blocking call stalls every concurrent diagnosis in the process.

❌ Wrong
```python
async def assess(photos: Sequence[EncodedPhoto]) -> dict[str, object]:
    return requests.post(PLANT_ID_URL, json=body(photos)).json()
```

✅ Right
```python
async def assess(
    http: httpx.AsyncClient, api_key: str, photos: Sequence[EncodedPhoto]
) -> PlantIdEvidence:
    res = await http.post(PLANT_ID_URL, params={"details": DETAILS}, headers={"Api-Key": api_key}, json=...)
    if res.is_error:
        raise SpecialistError(f"Plant.id responded {res.status_code}")
    return to_evidence(res.content)
```
CPU-heavy work, if it ever appears, goes to `asyncio.to_thread`. The ai-engine does no image processing: the browser already resized and re-encoded the photo.

## Bound every await with a timeout and keep task references

**Why:** An await with no timeout can hang a diagnosis forever, and a task with no stored reference can be garbage-collected mid-run.

❌ Wrong
```python
asyncio.create_task(log_usage(resp))
result = await plant_id.assess(http, key, photos)
```

✅ Right
```python
# jobs/diagnose.py
async with asyncio.timeout(DIAGNOSE_BUDGET_S):  # 90.0
    async with asyncio.TaskGroup() as tg:
        plant_id_task = tg.create_task(
            _attempt("Plant.id", (lambda: plant_id(photos)) if plant_id else None)
        )
        plantnet_task = tg.create_task(
            _attempt("PlantNet", (lambda: plantnet(photos)) if plantnet else None)
        )
    # then Perenual by species name, still inside the budget
```
Each vendor call also has its own client timeout: 20 s for the specialists, Perenual included (`SPECIALIST_TIMEOUT_S`), 45 s for Gemini, 30 s for OpenAI-compatible, 60 s for Claude.

## Log structured events with context, never with print

**Why:** Logs are queried by event name and fields across many concurrent diagnoses, and print output carries none.

❌ Wrong
```python
print(f"diagnosing {len(photos)} photos: {photos[0].data[:100]}")
```

✅ Right
```python
log = structlog.get_logger()
log.warning("specialist.failed", specialist=name, reason=reason)
log.info("llm.usage", model=model, input_tokens=usage.input_tokens, output_tokens=usage.output_tokens, cost_usd=cost)
```
- Event names are `area.event`: `ai_engine.start`, `specialist.failed`, `llm.usage`, `diagnosis.failed`.
- Never log photo bytes, base64, prompts or model answers.
- Later (phase 2, with latency tracking): `structlog.configure` with `JSONRenderer()` in production and a bound request id. Today structlog runs with its defaults.

## Sources
- https://www.python.org/downloads/release/python-3150rc3/
- https://docs.astral.sh/uv/concepts/projects/workspaces/
- https://docs.astral.sh/uv/concepts/projects/sync/
- https://github.com/astral-sh/ruff/blob/main/CHANGELOG.md
- https://github.com/astral-sh/ruff/blob/main/changelogs/0.16.x.md
- https://pydevtools.com/blog/ty-beta/
- https://pypi.org/project/pydantic-settings/
- https://docs.pydantic.dev/latest/
