# Atomic changes: commits, PRs, flags, contracts, tasks

An atomic change does one logical thing, builds, passes tests and can be reverted alone. Small changes get reviewed faster and more thoroughly and are easier to roll back (Google eng-practices). SmartBear's Cisco study found defect discovery falls off past 200–400 lines per review and 60–90 minutes of reviewing.

## Make one logical change per commit

**Why:** A commit you can describe in one line can be reviewed, bisected and reverted alone.

```
❌ "wip: diagnosis stuff + fix header + bump deps"
✅ feat(api): reject photos whose magic bytes are not JPEG or PNG
✅ fix(web): keep the result heading visible on iOS Safari
✅ chore(deps): bump hono to x.y.z
```

## Write Conventional Commits

**Why:** Type and scope make history scannable and drive changelogs and SemVer.

```
<type>(<scope>): <imperative summary, ≤72 chars>

<why, not what; optional>

Refs: LEAF-123
BREAKING CHANGE: <what breaks and how to migrate>
```

Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `build`, `ci`, `chore`, `revert`. Scopes match the app or package: `web`, `api`, `ai-engine`, `ui`, `validators`, `diagnosis-contract`, `api-client`, `config`; Dependabot uses `chore(deps)` and `ci(deps)`. Use `!` or a `BREAKING CHANGE:` footer for breaking changes.

On `main` only the squash commit survives, so the PR title must follow this format too (see below).

## Keep every commit green

**Why:** A red commit in history breaks `git bisect` and makes partial reverts unsafe.

```bash
# ✅ before each commit (Python packages run through turbo too)
pnpm turbo run lint typecheck test --affected
pnpm format:check
```

## Never mix refactor and behaviour change

**Why:** Reviewers cannot tell a moved line from a changed line; Google asks for refactors in separate CLs.

```
❌ feat(api): add a per-IP limit and move encoding into service.ts
✅ refactor(api): move photo encoding into diagnoses/service.ts   (no behaviour change)
✅ feat(api): limit diagnoses to 20 per hour per IP
```

Tiny in-place cleanups (renaming a local variable) may stay in the feature commit.

## Ship tests in the same commit as the logic

**Why:** A change without its test is not independently verifiable.

```
✅ apps/api/src/features/diagnoses/domain.ts
✅ apps/api/src/features/diagnoses/domain.test.ts
✅ apps/ai-engine/src/ai_engine/clients/plantnet.py
✅ apps/ai-engine/tests/unit/test_plantnet.py
```

Test-only prep (new fixtures, a test helper) can land first as its own commit.

## Keep PRs small, around 200 changed lines

**Why:** Google calls ~100 lines reasonable and ~1000 too large; review quality drops past 200–400 lines.

```
❌ PR: "Diagnosis v1" — 2,300 lines, 41 files, 3 apps
✅ PR 1 contract   ✅ PR 2 ai-engine   ✅ PR 3 api   ✅ PR 4 web
```

Generated files (`pnpm-lock.yaml`, `uv.lock`, `schema/diagnosis-contract.json`, `models.py`, `openapi.json`, `src/generated/schema.ts`) do not count, but list them in the description. When in doubt, go smaller.

## Write the PR title as the squash commit

**Why:** PRs are squash-merged, so the title becomes the only commit on `main`; `.github/workflows/pr-title.yml` (action-semantic-pull-request) fails a title that is not a Conventional Commit.

```
❌ Diagnosis tweaks
✅ feat(web): show what each specialist saw
```

Update the title when the PR's scope changes; the branch's own commit messages are not kept.

## Stack dependent PRs instead of growing one

**Why:** Stacking lets you keep working while PR 1 is in review, and each PR is still reviewed alone.

```
main ← feat/care-steps-contract ← feat/care-steps-ai-engine ← feat/care-steps-web
```

Each branch in the stack must build and pass on its own. Merge bottom-up; after each squash merge, rebase the next branch onto `main` (or use a stacking tool).

## Hide unfinished work behind a release flag

**Why:** Feature toggles let incomplete slices merge to trunk without users seeing them.

PlantSense has no flags yet. When a slice cannot ship in one PR, add one as a typed env var, read in one place:

```ts
// ✅ apps/web/src/lib/env.ts: add NEXT_PUBLIC_FLAG_CARE_STEPS to client, read it once
{publicEnv.NEXT_PUBLIC_FLAG_CARE_STEPS === "on" && <CareSteps steps={diagnosis.care_steps} />}
```

Every release flag gets a removal task when created. Remove it within two weeks of full rollout.

## Change the contract in its own commit, before its consumers

**Why:** Contract-first lets TS and Python move independently and keeps each commit green; CLAUDE.md requires it.

```
✅ commit 1 feat(diagnosis-contract): add optional care_steps to Diagnosis   (+ pnpm codegen output)
✅ commit 2 feat(ai-engine): fill care_steps in the Claude reconcile step
✅ commit 3 feat(web): render care_steps in DiagnosisResult
❌ one commit that changes diagnosis-contract, ai-engine and web together
```

Same for the API: change the route's zod/OpenAPI schema, run `pnpm codegen` to refresh `packages/api-client`, and commit that first, additive only. Remove old fields in a later contract change (expand/contract). For larger changes put the contract in its own PR.

## Make contract changes additive; break only with expand/contract

**Why:** web, api and ai-engine deploy separately and an open browser tab runs old web code; a removed field breaks the side that has not moved yet.

```
❌ rename `actions` → `care_steps` in Diagnosis
✅ add `care_steps`, mark `actions` deprecated, remove it after every reader moved
```

## Split work into atomic tasks before coding

**Why:** Each task independently shippable and testable means each can become one small PR.

```
❌ Task: "Build diagnosis"
✅ 1. diagnosis-contract: Diagnosis, SpecialistSources, DiagnoseRequest, DiagnoseResponse + codegen
✅ 2. ai-engine: clients/plant_id.py and clients/plantnet.py with fixture-response tests
✅ 3. ai-engine: clients/claude.py, jobs/diagnose.py, prompts/diagnose.system.v1.md
✅ 4. ai-engine: POST /v1/diagnoses behind the service token
✅ 5. api: POST /v1/diagnoses with magic-byte checks, body limit and per-IP rate limit
✅ 6. web: PhotoPicker with in-browser resize
✅ 7. web: DiagnosisResult and SpecialistEvidence
```

Use a layer × feature grid: each cell is one task. Every task has a done-check (a test or a visible behaviour).

## Revert, don't patch forward, when main breaks

**Why:** Small atomic commits make `git revert` cheap; a hurried fix on top often breaks something else.

```
✅ revert: feat(api): reject photos whose magic bytes are not JPEG or PNG

This reverts commit 1a2b3c4.
```

## Sources

- https://google.github.io/eng-practices/review/developer/small-cls.html
- https://www.conventionalcommits.org/en/v1.0.0/
- https://martinfowler.com/articles/feature-toggles.html
- https://www.martinfowler.com/bliki/ParallelChange.html
- https://www.thoughtworks.com/en-au/radar/techniques/api-expand-contract
- https://agileconnection.com/article/largest-case-study-code-reviews-ever
- https://tekin.co.uk/2020/05/proof-your-thousand-line-pull-requests-create-more-bugs
- https://research.google/pubs/modern-code-review-a-case-study-at-google/
- https://graphite.dev/guides/stacked-diffs
