# Hooks, dependency bots, CODEOWNERS, versioning

In the repo today: `.github/dependabot.yml` and the `pr-title` workflow. There are no git hooks, no commitlint, no CODEOWNERS and no Changesets; sections marked (later) describe the setup to add when the team grows.

## Use lefthook for git hooks, and keep them fast (later)
**Why:** Lefthook v2 is a single binary that runs TS and Python jobs in parallel. Hooks only touch staged files, and CI does the full run.
```yaml
# ❌ pre-commit runs the whole test suite, so people use --no-verify
pre-commit:
  jobs:
    - run: pnpm turbo run test
```
```yaml
# ✅ lefthook.yml
# yaml-language-server: $schema=https://lefthook.dev/schema.json
pre-commit:
  parallel: true
  jobs:
    - name: prettier
      glob: "*.{ts,tsx,js,json,md,yml}"
      run: pnpm prettier --write {staged_files}
      stage_fixed: true
    - name: eslint
      glob: "*.{ts,tsx}"
      run: pnpm eslint --fix {staged_files}
      stage_fixed: true
    - name: ruff
      glob: "*.py"
      run: uv run ruff check --fix {staged_files} && uv run ruff format {staged_files}
      stage_fixed: true
commit-msg:
  jobs:
    - run: pnpm commitlint --edit {1}
```
Not installed yet; CI (`pnpm format:check`, lint) is the gate. When added: `pnpm add -D -w lefthook`, and do not mix in husky or lint-staged.

## Enforce Conventional Commits with commitlint scopes (later)
**Why:** Scopes map to packages, so `git log` and release notes read per area.
Today only the PR title is checked (`amannn/action-semantic-pull-request` in `pr-title.yml`, default types, any scope). A local commitlint could look like:
```js
// later: commitlint.config.js
export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "scope-enum": [2, "always", ["web", "api", "diagnoses", "health", "ai-engine", "ai-engine/core",
      "ai-engine/clients", "ai-engine/jobs", "ai-engine/prompts", "ui", "validators",
      "api-client", "diagnosis-contract", "config", "ci", "deps", "repo"]],
  },
};
```

## Use Dependabot with groups and a cooldown
**Why:** Dependabot supports pnpm catalogs and uv. Groups keep PRs few, and the cooldown sits on top of pnpm's one-day `minimumReleaseAge`.
```yaml
# ✅ .github/dependabot.yml
version: 2
updates:
  - package-ecosystem: npm
    directory: /
    commit-message: { prefix: "chore(deps)" }
    schedule: { interval: weekly }
    cooldown: { default-days: 3 }
    groups:
      minor-and-patch:
        update-types: [minor, patch]
  - package-ecosystem: uv
    directory: /
    commit-message: { prefix: "chore(deps)" }
    schedule: { interval: weekly }
    cooldown: { default-days: 3 }
    groups:
      minor-and-patch:
        update-types: [minor, patch]
  - package-ecosystem: github-actions
    directory: /
    commit-message: { prefix: "ci(deps)" }
    schedule: { interval: weekly }
    cooldown: { default-days: 3 }
```
Do not add Renovate as well; pick one bot.

## Bump majors in their own PR
**Why:** A grouped PR with Next, Turbo and TypeScript majors cannot be bisected or reverted cleanly.
```text
❌ chore(deps): bump 14 packages (incl. next 16→17, typescript 6→7)
✅ chore(deps): bump minor and patch group
✅ chore(deps)!: upgrade typescript to 7 (separate PR, after typescript-eslint supports it)
```

## Keep CODEOWNERS small and path-based (later)
**Why:** The last matching line wins; once code-owner review is a required gate, contract and infra paths need named owners.
There is no CODEOWNERS file yet. When there is more than one team:
```text
# later: .github/CODEOWNERS
*                                  @plantsense/core
/apps/ai-engine/                   @plantsense/ai
/packages/diagnosis-contract/      @plantsense/ai @plantsense/web
/packages/api-client/openapi.json  @plantsense/api
/.github/                          @plantsense/core
/pnpm-workspace.yaml               @plantsense/core
/turbo.json                        @plantsense/core
/pyproject.toml                    @plantsense/core
```

## Skip Changesets until something is published
**Why:** All apps and packages are `private`. Changesets only pays off if a package such as `@repo/api-client` is ever published to npm for third parties.
```jsonc
// ✅ every internal package until then
{ "private": true, "version": "0.0.0" }
```

## Sources
- https://github.com/evilmartians/lefthook
- https://lefthook.dev/configuration/
- https://www.conventionalcommits.org/en/v1.0.0/
- https://docs.astral.sh/uv/guides/integration/dependabot/
- https://turborepo.dev/docs/core-concepts/internal-packages
