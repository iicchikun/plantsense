# Working atomically with Claude in this repo

How Claude plans, edits and commits so its output follows the same method as human work.

## Plan in atomic steps before editing

**Why:** A written list of small, testable steps keeps the diff reviewable and shows where to stop.

```
✅ Plan
1. refactor(diagnoses): move the size and magic-byte checks from service.ts into domain.ts   — check: existing api tests green
2. feat(diagnoses): reject duplicate photos with 422 duplicate_photo (+ domain and route tests)  — check: pnpm --filter @repo/api test
```

Each step names its commit message and its check.

## Commit after each green step

**Why:** Small commits are save points; a later mistake costs one step, not the session.

```bash
pnpm --filter @repo/api typecheck && pnpm --filter @repo/api test && git add -p && git commit -m "feat(diagnoses): reject duplicate photos with 422 duplicate_photo"
```

Commit only when the user asked for commits in this session; otherwise stage the step and say it is ready.

## Stage hunks, not whole folders

**Why:** `git add .` sweeps in stray files and unrelated edits.

```
❌ git add .
✅ git add apps/api/src/features/diagnoses/domain.ts apps/api/src/features/diagnoses/domain.test.ts
```

## Do not change behaviour while refactoring

**Why:** If tests change during a refactor, it is not a refactor.

```
❌ "while moving this, I also fixed the size check"
✅ refactor commit (tests untouched, all green) → separate fix commit with a new test
```

If you spot a bug mid-refactor, note it and fix it in the next step.

## Stay inside the task's slice

**Why:** Drive-by edits in other features inflate the PR and surprise reviewers.

```
❌ diagnoses task also reformats health/ and bumps 3 deps
✅ mention the health issue in the summary as a follow-up
```

## Put new code at the right level first time

**Why:** Moving code later is a refactor PR nobody planned.

Use the "Where does this code go?" guide in SKILL.md before creating a file. If unsure between two levels, pick the lower one.

## Follow the contract order across languages

**Why:** Editing the producer and consumer in one step hides breaking changes.

```
✅ step 1 packages/diagnosis-contract (+ regenerate Pydantic models) → step 2 apps/ai-engine → step 3 apps/api + packages/api-client → step 4 apps/web
```

## Stop and split when the diff grows past ~200 lines

**Why:** Past that size review quality drops; it is a signal the step was not atomic.

```bash
git diff --stat   # if > ~200 changed lines (excluding generated), split into another step or PR
```

## Report each step's result plainly

**Why:** The user should see what changed and what was verified without reading the diff.

```
✅ Step 2/2 done: duplicate photos now rejected in diagnoses/service.ts, 2 new tests, api tests green. Not run: web tests (untouched).
```

## Sources

- https://google.github.io/eng-practices/review/developer/small-cls.html
- https://www.conventionalcommits.org/en/v1.0.0/
- https://agileconnection.com/article/largest-case-study-code-reviews-ever
