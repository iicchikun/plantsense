# uv workspace (Python side)

Target: uv 0.13.x (released 2026-10-09; default stable Python is now 3.15, so pin ours). One virtual workspace at the repo root, next to the pnpm workspace.

## Use a virtual root with explicit members
**Why:** A root without a `[project]` table is a virtual workspace. It holds the shared lockfile and dev tools but is not itself a package.
```toml
# ❌ root pyproject.toml with [project] turns the repo root into a package
[project]
name = "plantsense"
```
```toml
# ✅ root pyproject.toml
[tool.uv]
required-version = ">=0.13,<0.14"

[tool.uv.workspace]
members = ["apps/ai-engine", "packages/diagnosis-contract/py"]

[dependency-groups]
dev = ["ruff==0.17.0", "pyright==1.1.414", "pytest~=9.1", "pytest-asyncio~=1.4", "import-linter~=2.5"]
```

## Pin one Python for the whole workspace
**Why:** A workspace uses one `requires-python`, the intersection of all members. uv 0.13 changed its default Python, so leave nothing implicit.
```bash
# ❌ relying on whatever uv picks
uv sync
```
```bash
# ✅ commit .python-version at the root
echo "3.14" > .python-version
```
```toml
# apps/ai-engine/pyproject.toml
[project]
requires-python = ">=3.14,<3.15"  # move to 3.15 in its own PR
```

## Depend on members with workspace = true
**Why:** This resolves the dependency from the repo and installs it editable, never from PyPI.
```toml
# ❌ a path dependency bypasses the workspace lock
[tool.uv.sources]
diagnosis-contract = { path = "../../packages/diagnosis-contract/py" }
```
```toml
# ✅ apps/ai-engine/pyproject.toml
[project]
dependencies = [
  "fastapi==0.143.1",
  "uvicorn[standard]~=0.54",
  "pydantic~=2.14",
  "pydantic-settings~=2.16",
  "structlog~=26.1",
  "httpx~=0.28",
  "anthropic>=1.14,<2",
  "google-genai>=2.31,<3",
  "openai>=3.35,<4",
  "diagnosis-contract",
]

[tool.uv.sources]
diagnosis-contract = { workspace = true }
```

## Commit uv.lock and install with --locked
**Why:** `--locked` fails if `uv.lock` is out of date with the pyproject files, so drift is caught in CI and not in production.
```bash
# ❌ silently re-resolves in CI
uv sync
```
```bash
# ✅ CI
uv sync --locked --all-packages
uv lock --check                 # contracts job
# ✅ local after editing a pyproject.toml
uv lock && git add uv.lock
```

## Configure Ruff once at the root
**Why:** One lint and format style across members. A member overrides only by extending the root file.
```toml
# ✅ root pyproject.toml
[tool.ruff]
target-version = "py314"
line-length = 100
[tool.ruff.lint]
select = ["E", "F", "W", "I", "UP", "B", "SIM", "RUF", "ASYNC", "BLE", "TRY", "S", "DTZ",
          "T20", "PT", "N", "PL", "ANN", "TID"]
ignore = ["PLR0913", "TRY003"]

[tool.ruff.lint.extend-per-file-ignores]
# generated; regenerate instead of editing
"packages/diagnosis-contract/py/src/diagnosis_contract/models.py" = ["ALL"]
```
```toml
# apps/ai-engine/pyproject.toml, only if it truly needs an override
[tool.ruff]
extend = "../../pyproject.toml"
```

## Pin uv and cache it in CI
**Why:** The uv version decides lock semantics. The Astral docs call pinning it best practice.
```yaml
# ✅ .github/workflows/ci.yml (verify and contracts)
- uses: astral-sh/setup-uv@1c37ad07a6a961277cf70c0d37d6f313000f5884 # v10.3.0
  with: { version: "0.13.1", enable-cache: true }
- run: uv sync --locked --all-packages
```

## Leave a package out of the workspace when its requirements conflict
**Why:** Members share one resolution. A member with conflicting pins should be its own project with its own lock.
```toml
# ✅ a separate project linked by path instead of membership
[tool.uv.sources]
legacy-tool = { path = "tools/legacy-tool" }
```

## Sources
- https://docs.astral.sh/uv/concepts/projects/workspaces/
- https://docs.astral.sh/uv/guides/integration/github/
- https://docs.astral.sh/uv/guides/integration/dependabot/
- https://docs.astral.sh/uv/guides/integration/renovate/
- https://newreleases.io/project/github/astral-sh/uv/release/0.13.0
- https://turborepo.dev/docs/guides/tools/python
