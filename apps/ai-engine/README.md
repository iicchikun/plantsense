# ai-engine

Python 3.14, managed by uv 0.13 from the repo root workspace. One FastAPI process that owns every model and vendor
call PlantSense makes.

```bash
uv sync --locked --all-packages
pnpm --filter @repo/ai-engine dev      # FastAPI on :8900 with reload
pnpm --filter @repo/ai-engine start    # FastAPI, production (no reload)
```

apps/api calls it with `Authorization: Bearer $AIE_SERVICE_TOKEN`.
