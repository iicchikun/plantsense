---
name: monorepo-workflow
description: >-
  How the PlantSense monorepo is wired and how changes flow through it: pnpm 11 workspaces and catalogs,
  Turborepo 2.11 tasks, caching, --affected and boundaries, the uv workspace for Python, shared TS/ESLint/Prettier
  presets, internal packages, env validation, OpenAPI and diagnosis-contract codegen with drift checks, GitHub Actions CI,
  Dependabot, the PR-title check and the atomic-change git workflow (hooks and CODEOWNERS later). Use when adding or moving a package,
  adding a dependency, editing package.json, pnpm-workspace.yaml, turbo.json, pyproject.toml, uv.lock, tsconfig or
  eslint config, touching .github/, adding an env var, changing an API route or a diagnosis-contract schema,
  or planning commits, PRs, stacks or a feature flag.
paths:
  - "package.json"
  - "pnpm-workspace.yaml"
  - "turbo.json"
  - "**/turbo.json"
  - "pyproject.toml"
  - "uv.lock"
  - ".github/**"
  - "packages/config/**"
  - "**/tsconfig*.json"
  - "**/eslint.config.*"
---

# Monorepo workflow

One repo, two languages, one CI. pnpm 11 and Turborepo 2.11 run the TypeScript side (apps/web, apps/api and
packages/*). A virtual uv 0.13 workspace runs the Python side (apps/ai-engine plus the Python half of diagnosis-contract
in `packages/diagnosis-contract/py`), and a small package.json shim puts it in the same Turbo graph. Contracts cross the language line only through
committed, generated files, and CI fails if they drift. Every change lands as a small, green, squash-merged PR.
Pinned versions (verified 2026-10-15 while scaffolding): pnpm 11.28 (12.x exists; upgrade in its own PR), Node 24, turbo 2.11, TypeScript 6.0 (not 7 yet), ESLint 10, uv 0.13, Python 3.14 (not 3.15 yet; move in its own PR).

## Topics

### [pnpm workspaces](reference/pnpm-workspaces.md)
- Pin pnpm and Node in the root package.json
- Put pnpm settings in pnpm-workspace.yaml, not package.json or .npmrc
- Keep one lockfile at the repo root
- Link internal packages with workspace:*
- Share external versions through catalogs
- Turn on strictPeerDependencies
- Allow a peer exception only with a reason and a check
- Allow install scripts explicitly with allowBuilds
- Keep the supply-chain delay on
- Add dependencies to the package that uses them

### [Turborepo](reference/turborepo.md)
- Define every task with honest inputs and outputs
- Declare every env var a task reads
- Put package-specific config in a package turbo.json
- Run only affected work in CI
- Use the remote cache with OIDC in CI
- Enforce package boundaries with tags
- Use input modes for codegen chains
- Bring Python into the graph with a package.json shim

### [uv workspace](reference/python-uv-workspace.md)
- Use a virtual root with explicit members
- Pin one Python for the whole workspace
- Depend on members with workspace = true
- Commit uv.lock and install with --locked
- Configure Ruff once at the root
- Pin uv and cache it in CI
- Leave a package out of the workspace when its requirements conflict

### [Shared config, internal packages, env](reference/shared-config-and-packages.md)
- Ship all presets from packages/config
- Extend the preset and set types explicitly
- Use ESLint flat config with defineConfig in every package
- Reference the shared Prettier config by name
- Choose just-in-time or compiled for each internal package
- Never import an app from another app or package
- Use subpath imports instead of paths inside packages
- Validate env at startup, per app

### [Contracts and codegen](reference/contracts-codegen.md)
- Emit the OpenAPI spec as a committed file
- Generate the TS client from the spec, never hand-write it
- Keep diagnosis-contract schemas in Zod and generate the rest
- Fail CI when generated code drifts
- Change a contract additively first
- Version the public API path

### [GitHub Actions CI](reference/ci-github-actions.md)
- Run one CI workflow on pull_request, merge_group and push to main
- Check out full history and run only affected tasks
- Never put a paths filter on a required workflow
- Require one aggregator check, not every job
- Lint the PR title because it becomes the squash commit
- Check the lockfiles in the verify and contracts jobs
- Vercel deploys every app from `main`; each app's `vercel.json` says how
- Cache with the tools' own caches, not hand-rolled actions/cache keys

### [Hooks, bots, CODEOWNERS](reference/repo-hygiene.md)
- Use lefthook for git hooks, and keep them fast (later)
- Enforce Conventional Commits with commitlint scopes (later)
- Use Dependabot with groups and a cooldown
- Bump majors in their own PR
- Keep CODEOWNERS small and path-based (later)
- Skip Changesets until something is published

### [Git workflow and atomic changes](reference/git-workflow-atomic-changes.md)
- Write Conventional Commit messages with a package scope
- Make each commit one logical change that builds and passes tests
- Keep PRs under about 400 changed lines, excluding generated files
- Stack PRs for a feature that needs more than one
- Ship unfinished features behind a flag, not on a long-lived branch
- Squash-merge with the PR title as the commit message
- Rebase your branch; never merge main into it
- Never rewrite main

## Never do
- Never import from `apps/*` in another app or in a package. Shared code moves to `packages/*`.
- Never add a plant API client or an LLM SDK (Anthropic, google-genai, openai) to apps/web or apps/api. Every model and vendor call lives in apps/ai-engine.
- Never hand-edit `src/generated/**`, `openapi.json` or `packages/diagnosis-contract/py/src/diagnosis_contract/models.py`. Change the source and run `pnpm codegen`.
- Never add a second lockfile or run `uv sync`/`pnpm install` in CI without `--locked`/`--frozen-lockfile`.
- Never put pnpm settings in package.json's `pnpm` field or in `.npmrc` (pnpm 11 ignores them).
- Never upgrade to TypeScript 7 while typescript-eslint's peer range stops at 6.x.
- Never add `paths:` filters to a workflow that reports a required check.
- Never read an env var outside the app's env module (`apps/web/src/lib/env.ts`, `apps/api/src/env.ts`, `AIE_*` in `apps/ai-engine/src/ai_engine/settings.py`), and add any var a turbo task reads at build or test time to that app's `turbo.json` `env` list.
- Never keep a feature branch alive for more than a few days. Merge behind a flag.

Migration rules (one migration per PR, never edit an applied one, expand before contract) apply to `packages/db`; Vercel never migrates, see `docs/deploy.md`.

## ATOM in this app

This skill owns the **atomic changes** half of ATOM. The Atomic Design half (atoms in `packages/ui/src/atoms`, feature molecules and
organisms in `apps/web/src/features/diagnosis/{molecules,organisms}`, the page in `apps/web/src/app/page.tsx`) belongs to the UI skills.
Here it shows up only as package layout and scopes: a new atom is `feat(ui): add Input atom with tests`, and using it in a feature is a
separate `feat(web): ...` commit.

**Rules of the unit**
- One logical change per commit, one purpose per PR, about 400 changed lines max (generated files and lockfiles not counted, but kept in their own commit).
- Every commit on `main` builds, lints, typechecks and passes tests. The merge queue proves it before it lands.
- Squash merge only. The PR title is a Conventional Commit (checked by `pr-title.yml`) and becomes the only commit on `main`.
- Big features become a stack, bottom-up: contract → ai-engine → api → web. Unfinished UI ships behind a constant or env flag (no flag service in v1).

**Atomic backend changes**
- **Contract before consumers.** A diagnosis change lands first as an additive change in `packages/diagnosis-contract`
  (Zod source, `schema/diagnosis-contract.json` and the regenerated `models.py` in the same PR). ai-engine, api and web adopt it in their own PRs.
- **Public routes the same way.** A route change lands in `apps/api` with the regenerated `packages/api-client/openapi.json`
  and `src/generated/schema.ts` in the same PR. web adopts it in its own PR.
- **Expand → migrate → contract.** Add the new field, fill it, switch readers, then remove the old one
  in a later PR after the deploy. Each step is safe while old and new code run side by side.
- **Version the public API.** Routes live under `/v1` (`POST /v1/diagnoses` on both api and ai-engine). Remove a field only after it has been
  `deprecated` and every consumer has stopped reading it. A breaking shape that cannot be added side by side goes to `/v2`.

**Good vs bad**
```text
✅ feat(diagnosis-contract): add retake_advice to Diagnosis
✅ feat(diagnoses): reject photos whose magic bytes are not JPEG or PNG
✅ feat(ai-engine/jobs): call Plant.id and PlantNet in parallel in diagnose
✅ chore(api-client): regenerate from openapi.json
✅ chore(deps): bump minor and patch group
✅ refactor(diagnosis-contract)!: remove deprecated issue.evidence_text

❌ feat: diagnosis stuff                         (no scope, no single purpose)
❌ feat(api): add rate limit + result UI + new prompt + bump next   (four changes)
❌ feat(diagnosis-contract): rename likelihood to confidence everywhere   (contract break with no expand step)
```
