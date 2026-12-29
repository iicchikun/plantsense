# GitHub Actions CI, required checks and preview deploys

Two workflows exist: `.github/workflows/ci.yml` (jobs `verify`, `contracts`, `secrets`, `ci-ok`) and `.github/workflows/pr-title.yml`. Actions in use: `actions/checkout` v7.0.1, `pnpm/action-setup` v6.1.0, `actions/setup-node` v7.1.0, `astral-sh/setup-uv` v10.3.0, `amannn/action-semantic-pull-request` v6.1.1. Each is pinned to a full commit SHA with a `# vX.Y.Z` comment; Dependabot bumps them.

## Run one CI workflow on pull_request, merge_group and push to main
**Why:** Without `merge_group`, required checks never report in the merge queue and the queue stalls.
```yaml
# ❌ the merge queue waits forever
on: [pull_request]
```
```yaml
# ✅ .github/workflows/ci.yml
name: ci
on:
  pull_request:
  merge_group:
  push:
    branches: [main]
concurrency:
  group: ci-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true
permissions:
  contents: read
```

## Check out full history and run only affected tasks
**Why:** `--affected` needs the commits between base and head. A shallow clone makes every package look changed.
```yaml
# ❌ default depth 1, so every PR runs everything
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```
```yaml
# ✅ job "verify" (contracts uses the same setup steps without fetch-depth)
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
  with: { fetch-depth: 0, persist-credentials: false }
- uses: pnpm/action-setup@ea17c68df8912ef543352723c149a84f56e3d413 # v6.1.0
- uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
  with: { node-version-file: .node-version, cache: pnpm }
- uses: astral-sh/setup-uv@1c37ad07a6a961277cf70c0d37d6f313000f5884 # v10.3.0
  with: { version: "0.13.1", enable-cache: true }
- run: pnpm install --frozen-lockfile
- run: uv sync --locked --all-packages
- run: pnpm turbo boundaries
- run: pnpm format:check
- name: Lint, typecheck, test and build (everything on main)
  run: pnpm turbo run lint typecheck test build ${{ github.event_name == 'push' && '' || '--affected' }}
  env:
    TURBO_SCM_BASE: ${{ github.event.merge_group.base_sha || github.event.pull_request.base.sha }}
    NEXT_PUBLIC_API_URL: http://localhost:8890
```
On push to main everything runs. `NEXT_PUBLIC_API_URL` is set because `next build` validates `src/lib/env.ts`.

## Never put a paths filter on a required workflow
**Why:** A workflow skipped by `paths:` leaves its check pending and blocks the merge. A job skipped by `if:` reports success.
```yaml
# ❌
on:
  pull_request:
    paths: ["apps/api/**"]
```
```yaml
# ✅ filter inside the workflow (turbo --affected or a job-level if:), e.g. the eval job once its quota exists (next)
jobs:
  ai-engine-eval:
    if: contains(github.event.pull_request.labels.*.name, 'eval')
```

## Require one aggregator check, not every job
**Why:** Job names change. A single always-running `ci-ok` job is the only name the ruleset needs to know.
```yaml
# ✅ .github/workflows/ci.yml
ci-ok:
  needs: [verify, contracts, secrets]
  if: always()
  runs-on: ubuntu-latest
  steps:
    - run: |
        echo '${{ toJSON(needs) }}' | jq -e 'to_entries | all(.value.result == "success" or .value.result == "skipped")'
```
The `secrets` job downloads the gitleaks 8.30.1 CLI, verifies its sha256 and runs `gitleaks git --redact` over the full history. Ruleset on `main` (configured in GitHub, not in the repo): require `ci-ok` and `pr-title`, require a linear history, enable the merge queue, and block force pushes.

## Lint the PR title because it becomes the squash commit
**Why:** With squash merging, the PR title is the only commit message that reaches `main`.
```yaml
# ✅ .github/workflows/pr-title.yml (job name: pr-title)
on:
  pull_request:
    types: [opened, edited, synchronize, reopened]
permissions:
  pull-requests: read
jobs:
  pr-title:
    runs-on: ubuntu-latest
    steps:
      # The PR title becomes the squash commit on main
      - uses: amannn/action-semantic-pull-request@48f256284bd46cdaab1048c3721360e808335d50 # v6.1.1
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

## Check the lockfiles in the verify and contracts jobs
**Why:** A stale `uv.lock` or `pnpm-lock.yaml` must fail on the PR, not on deploy. There is no separate lockfiles job.
```yaml
# ✅ verify and contracts both install strictly
- run: pnpm install --frozen-lockfile
- run: uv sync --locked --all-packages
# ✅ last step of contracts
- run: uv lock --check
```

## Vercel deploys every app from `main`; each app's `vercel.json` says how
**Why:** One place per app for build, region and branch rules, reviewed like code. The runbook is `docs/deploy.md`.
- Three projects: `apps/web`, `apps/api`, `apps/ai-engine`. Only `main` deploys (`git.deploymentEnabled`).
- web and api skip commits that don't touch them (`turbo-ignore`). ai-engine always deploys: its Python contract package and `uv.lock` are outside Turbo's graph.
- Vercel needs a module-level app: `apps/api/src/vercel/index.ts` and `apps/ai-engine/vercel_app.py` (its builder can't find entries inside `src/`).
- Try a build locally without logging in: copy the repo elsewhere, add `.vercel/project.json` with the `framework` and `rootDirectory` settings, run `vercel build --prod --yes`.

## Cache with the tools' own caches, not hand-rolled actions/cache keys
**Why:** `setup-node` with `cache: pnpm` and `setup-uv` with `enable-cache` already key on the lockfiles. There is no Turbo remote cache yet.
```yaml
# ❌ key on package.json, which misses lockfile-only changes
- uses: actions/cache@v4
  with: { path: node_modules, key: ${{ hashFiles('**/package.json') }} }
```

## Sources
- https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks
- https://github.com/orgs/community/discussions/44490
- https://turborepo.dev/docs/guides/ci-vendors/github-actions
- https://turborepo.dev/docs/crafting-your-repository/constructing-ci
- https://docs.astral.sh/uv/guides/integration/github/
- https://vercel.com/docs/monorepos
- https://turborepo.dev/docs/guides/skipping-tasks
