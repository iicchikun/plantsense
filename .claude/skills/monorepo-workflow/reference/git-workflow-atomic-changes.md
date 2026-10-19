# Git workflow and atomic changes

Trunk-based: `main` is always deployable. Branches are short-lived (`feat/diagnosis-upload-limits`, `fix/web-photo-picker-preview`), merged through the merge queue with squash, and deleted on merge.

## Write Conventional Commit messages with a package scope
**Why:** The type tells reviewers the risk, the scope tells them where to look, and `!` flags breaking changes.
```text
❌ wip
❌ fix stuff in upload + update ui + bump deps
❌ feat: changes
✅ feat(diagnoses): rate limit POST /v1/diagnoses per IP
✅ fix(web): keep photo previews when a third photo is rejected
✅ feat(diagnosis-contract): add issue.confidence
✅ refactor(ai-engine/jobs): extract candidate merge into core
✅ chore(deps): bump minor and patch group
✅ feat(api)!: drop issue.likelihood from /v1/diagnoses
```

## Make each commit one logical change that builds and passes tests
**Why:** `git bisect` and `git revert` only work when every commit on main is green and self-contained.
```text
❌ one commit: upload limits + route + prompt change + result UI + typo fixes
✅ 1 feat(diagnosis-contract): add MAX_PHOTOS
✅ 2 feat(diagnoses): reject photos over MAX_PHOTO_BYTES with 413 photo_too_large
✅ 3 feat(web): disable PhotoPicker inputs at MAX_PHOTOS
```
Formatting-only or rename-only changes get their own `style:` or `refactor:` commit, never mixed with behavior.

## Keep PRs under about 400 changed lines, excluding generated files
**Why:** Review quality drops sharply on large diffs. Lockfiles, `openapi.json` and `src/generated/**` (and the generated Pydantic models) are not counted, but they get their own commit.
```text
❌ feat: diagnosis v1 (+4,812 −390, 61 files)
✅ feat(diagnosis-contract): add Diagnosis and Issue schemas             (+180)
✅ feat(ai-engine/jobs): add diagnose job with Plant.id and PlantNet      (+260)
✅ feat(diagnoses): add POST /v1/diagnoses forwarding to ai-engine        (+220)
✅ feat(web): add DiagnosisResult organism                                (+150)
```

## Stack PRs for a feature that needs more than one
**Why:** Each layer gets its own review and CI, and the rest of the stack rebases when a lower layer merges. Optional tooling: GitHub's stacked PRs (public preview).
```bash
# ✅ with the gh-stack extension (gh 2.90+)
gh extension install github/gh-stack
# each branch targets the one below it: contract → ai-engine → api → web
```
Each layer must pass CI by itself. Never stack on an unmerged layer that is red.

## Ship unfinished features behind a flag, not on a long-lived branch
**Why:** A branch that lives for weeks rots with conflicts. A flag lets half-built work merge safely.
```ts
// ❌ feature/care-tips branch, 5 weeks old, 900 commits behind main
```
```ts
// ✅ v1 has no flag service: a typed constant, off by default, removed when done
const SHOW_CARE_TIPS = false;
return SHOW_CARE_TIPS ? <CareTips /> : null;
```
If a flag must differ per environment, add it as a validated env var (`NEXT_PUBLIC_*` in `src/lib/env.ts`). A flag service comes later. Remove the flag in its own `chore(web): remove care tips flag` PR once it is fully on.

## Squash-merge with the PR title as the commit message
**Why:** Main gets one Conventional Commit per PR, linear history, and a clean revert target. Fix-up commits stay on the branch.
```text
❌ merge commit "Merge branch 'feat/x' into main" + 11 "fix lint" commits
✅ squash: "feat(diagnoses): rate limit POST /v1/diagnoses per IP (#42)"
```
Repository settings: allow only squash merging, default the message to "Pull request title and description", require linear history, and delete branches after merge.

## Rebase your branch; never merge main into it
**Why:** Merge commits on a branch make the stack and the squash diff noisy.
```bash
# ❌
git merge origin/main
# ✅
git fetch origin && git rebase origin/main && git push --force-with-lease
```

## Never rewrite main
**Why:** Other people and deployed services already depend on that history.
```bash
# ❌
git push --force origin main
# ✅ revert with a new commit
git revert <sha>
```
The rule against editing applied migrations comes back with the database.

## Sources
- https://www.conventionalcommits.org/en/v1.0.0/
- https://docs.github.com/en/pull-requests/get-started/stacked-prs-quickstart
- https://infoq.com/news/2026/04/github-stacked-prs
- https://github.github.com/gh-stack/
- https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks
