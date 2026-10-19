---
name: atom-approach
description: >-
  The ATOM approach used across every app and package in the PlantSense monorepo: Atomic Design for UI (tokens, atoms, molecules, organisms, templates, pages), the matching idiomatic atomic structure for backend code (Hono features in apps/api, FastAPI contracts/core/clients/jobs/entrypoints in apps/ai-engine), atomic data (retries that never double-charge vendor quota, expand/contract for diagnosis-contract and OpenAPI) and atomic changes (one logical change per commit, Conventional Commits, small squash-merged PRs with a linted title, contract in its own commit first). Use when creating a component, file, feature folder, route, service, vendor client, job, prompt or contract change; when deciding where code belongs or which atomic level a component is; when planning a task, splitting work, writing a commit message, or preparing a PR; or when another skill's "ATOM in this app" section points here.
paths:
  - "**"
---

# ATOM approach

ATOM means two things here, and both apply everywhere. **Atomic structure:** build from small single-purpose units composed upward, using Brad Frost's levels for UI and each backend stack's own idiom for server code (contracts and pure domain → outbound clients → services or jobs → thin handlers → composition). **Atomic changes:** every commit, PR, contract change and task does one logical thing, stays green, and can ship or revert alone. The levels are a mental model for "where does this go and what may it import", not a debate topic: when unsure, pick the lower level and move on. Imports only point downward.

## Mapping table

| ATOM level | Web UI (`apps/web`, `packages/ui`) | Hono API (`apps/api`) | FastAPI ai-engine (`apps/ai-engine`) |
|---|---|---|---|
| Tokens (sub-atomic) | `packages/ui/src/tokens` (`tokens.ts` + `theme.css`) | `src/env.ts`, constants (`MAX_PHOTO_BYTES`) | `settings.py` (`Settings`, `AIE_*`), prompt files in `prompts/` |
| Atoms | `packages/ui/src/atoms` (shadcn on Base UI) | `@repo/diagnosis-contract` / `@repo/validators` schemas + pure fns in `features/<d>/domain.ts` | `contracts/` + `diagnosis_contract` models, pure fns in `core/` |
| Molecules | `apps/web/src/features/<d>/molecules` (`PhotoThumb`, `IssueItem`) | `src/clients/ai-engine.ts` (outbound client), `src/http/` helpers | `clients/` (`plant_id.py`, `plantnet.py`, `perenual.py`, `gemini.py`, `openai_compat.py`, `claude.py`) |
| Organisms | `apps/web/src/features/<d>/organisms` (`PhotoPicker`, `DiagnosisResult`, `DiagnoseScreen`) | `features/<d>/service.ts` (use case) | `jobs/diagnose.py` (one use case per file) |
| Templates | none yet (one screen); `apps/web/src/templates` when a second layout appears | `features/<d>/routes.ts` (`createRoute` + thin handler) | `entrypoints/http/routers/` (thin path operations) |
| Pages | `apps/web/src/app/**/page.tsx` route segments | `src/app.ts` (`createApp`, `app.route()`) | `entrypoints/http/app.py` (`create_app()`, `include_router`) |

## Topics

### [Atomic Design for UI](reference/atomic-design-ui.md)
- Put every raw value in tokens, never in components
- Classify with the decision rules, not by size
- Keep packages/ui domain-free
- Put molecules and organisms next to their feature
- Treat shadcn/ui output as atoms you own
- Keep atoms and molecules free of data fetching and app state
- Push `"use client"` down to the leaves
- Make templates layout-only, pages data-only
- Write a test for every atom and every organism with logic
- Do not abstract until the third use
- Import downward only

### [Atomic structure for backend code](reference/atomic-backend.md)
- Group by feature, then by layer
- Keep the domain layer pure
- Let the outbound client only talk to ai-engine
- Put each use case in one service function
- Keep route handlers thin
- Compose the app in one place
- Inject dependencies at the edge
- Never import across features' internals
- Structure FastAPI the same way

### [Atomicity in data](reference/atomic-data.md)
- Never retry a whole diagnosis
- Keep network calls out of transactions once a DB exists
- Change contracts with expand / contract

### [Atomic changes](reference/atomic-changes.md)
- Make one logical change per commit
- Write Conventional Commits
- Keep every commit green
- Never mix refactor and behaviour change
- Ship tests in the same commit as the logic
- Keep PRs small, around 200 changed lines
- Write the PR title as the squash commit
- Stack dependent PRs instead of growing one
- Hide unfinished work behind a release flag
- Change the contract in its own commit, before its consumers
- Make contract changes additive; break only with expand/contract
- Split work into atomic tasks before coding
- Revert, don't patch forward, when main breaks

### [Working atomically with Claude](reference/working-atomically-with-claude.md)
- Plan in atomic steps before editing
- Commit after each green step
- Stage hunks, not whole folders
- Do not change behaviour while refactoring
- Stay inside the task's slice
- Put new code at the right level first time
- Follow the contract order across languages
- Stop and split when the diff grows past ~200 lines
- Report each step's result plainly

## Never do

- Hard-code colors, spacing or radii in a component instead of using semantic tokens.
- Put domain words, data fetching or API calls in `packages/ui`.
- Import upward (atom → organism, `packages/*` → `apps/*`, `core/` → `clients/`) or into another feature's internals.
- Write business rules in route handlers, React pages, or FastAPI path operations.
- Call a plant API or an LLM from `apps/web` or `apps/api`; every model and vendor call lives in `apps/ai-engine/src/ai_engine/clients/`.
- Send photos or PII to anyone but Plant.id, PlantNet and the configured model provider(s) (Google for Gemini, the OpenAI-compatible host, Anthropic); Perenual gets a species name only.
- Log photo bytes or base64 (log size, type, count, hash at most).
- Rename or drop a field in `diagnosis-contract` or the OpenAPI spec in one step.
- Change `diagnosis-contract` or an OpenAPI schema in the same commit as its consumers.
- Mix a refactor with a behaviour change, or commit a red build.
- Open a PR over ~400 changed lines (excluding generated files) without splitting or stacking it.
- Argue molecule vs organism for more than a minute.

## Where does this code go?

1. Raw design value? → `packages/ui/src/tokens` (`tokens.ts` and `theme.css`, same commit)
2. Generic UI element, no domain words? → `packages/ui/src/atoms` (`Button`, `Badge`, `Spinner`); add `shadcn` components here
3. Small group of atoms for the diagnosis feature? → `apps/web/src/features/diagnosis/molecules` (`PhotoThumb`, `IssueItem`)
4. Page section that knows the domain or owns state? → `apps/web/src/features/diagnosis/organisms` (`PhotoPicker`, `DiagnosisResult`, `DiagnoseScreen`); hooks in `hooks/`, pure helpers in `lib/`
5. Route segment? → `apps/web/src/app/**/page.tsx` (Server Component that renders organisms); a layout with slots → `apps/web/src/templates` once a second screen needs it
6. Call from web to the api? → `browserApi` (`apps/web/src/lib/api/browser.ts`) inside a TanStack Query hook; no Server Actions or route handlers
7. Shared error or health shape? → `packages/validators` (`Problem`, `HealthResponse`)
8. Diagnosis shapes, request body, `MAX_PHOTOS`? → `packages/diagnosis-contract` (Zod → JSON Schema → generated `diagnosis_contract` Pydantic models)
9. Business rule with no I/O? → `apps/api/src/features/<d>/domain.ts` (`sniffPhotoType`, `MAX_PHOTO_BYTES`), or `apps/ai-engine/src/ai_engine/core/`
10. Feature middleware (rate limit)? → `apps/api/src/features/diagnoses/rate-limit.ts`; shared HTTP plumbing (problem+json, router, logger, client IP) → `apps/api/src/http/`
11. Call from api to ai-engine? → `apps/api/src/clients/ai-engine.ts`; call to Plant.id, PlantNet, Perenual or a model provider → one module in `ai_engine/clients/`
12. A use case (several steps)? → `apps/api/src/features/<d>/service.ts` (`createDiagnosis`), or `ai_engine/jobs/` (`diagnose.py`)
13. Prompt text? → a versioned file in `apps/ai-engine/prompts/` (`diagnose.system.v1.md`), loaded by `jobs/assets.py`, never inline in code
14. HTTP wiring? → `features/<d>/routes.ts` / `entrypoints/http/routers/`; mounting → `src/app.ts` / `entrypoints/http/app.py`

## Before you commit

- [ ] The commit does one logical thing and the message says it in one line.
- [ ] Message follows Conventional Commits with a scope (`feat(api): ...`).
- [ ] No refactor mixed with behaviour change.
- [ ] Typecheck, lint and tests pass for affected packages (`pnpm turbo run lint typecheck test --affected`; this covers the Python packages too).
- [ ] New or changed logic has tests in this commit.
- [ ] Only intended files are staged; no secrets, `.env`, personal test photos, or debug output.
- [ ] New code sits at the right level and imports only downward.

## Before you open a PR

- [ ] One purpose; under ~200 changed lines (excluding generated), or split/stacked.
- [ ] PR title is a Conventional Commit (CI lints it); it becomes the squash commit on `main`.
- [ ] Every commit in the PR is green on its own.
- [ ] Contract changes (`diagnosis-contract`, OpenAPI, validators) are additive and sit in their own commit before consumers; `pnpm codegen` output is committed (CI fails on drift).
- [ ] Unfinished user-facing work is behind a release flag with a removal task.
- [ ] Nothing new retries `POST /v1/diagnoses` or a whole diagnosis (that bills Plant.id, PlantNet and the model twice and spends Perenual's daily quota).
- [ ] New atoms and organisms with logic have tests.
- [ ] Description says what, why, how it was tested, and what follows in the stack.
