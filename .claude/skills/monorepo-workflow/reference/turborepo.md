# Turborepo (2.11.x)

Target: turbo 2.11.x (input modes and `--affected` with `--filter` arrived in 2.10). Upgrade with `npx @turbo/codemod migrate`. Keys use `tasks` (not `pipeline`), and the schema is `https://turborepo.dev/schema.json`.

## Define every task with honest inputs and outputs
**Why:** The cache key comes from `inputs`, and the cache restores only `outputs`. Wrong globs give stale builds or no cache hits.
```jsonc
// ❌ no outputs, so a cache hit restores logs but no .next folder
{ "tasks": { "build": {} } }
```
```jsonc
// ✅ turbo.json (the real root file)
{
  "$schema": "https://turborepo.dev/schema.json",
  "ui": "stream",
  "tasks": {
    "build": {
      "dependsOn": ["^build", "codegen"],
      "inputs": ["$TURBO_DEFAULT$", ".env*"],
      "outputs": [".next/**", "!.next/cache/**", "dist/**"]
    },
    "codegen": { "dependsOn": ["^build"], "outputs": ["src/generated/**", "openapi.json"] },
    "typecheck": { "dependsOn": ["^build", "codegen"] },
    "lint": { "dependsOn": ["^build"] },
    "test": { "dependsOn": ["^build", "codegen"], "outputs": [] },
    "dev": { "dependsOn": ["^build"], "cache": false, "persistent": true }
  }
}
```
`^build` is there because compiled packages (validators, diagnosis-contract, api-client) must emit `dist/` before consumers typecheck, test or lint.

## Declare every env var a task reads
**Why:** `envMode` defaults to `strict`, so an undeclared variable is removed from the task's environment and is not part of the hash.
```jsonc
// ❌ next build inlines NEXT_PUBLIC_API_URL but it is not in the hash, so a cache hit ships the wrong URL
{ "tasks": { "build": { "outputs": [".next/**"] } } }
```
```jsonc
// ✅ apps/web/turbo.json
{
  "extends": ["//"],
  "tags": ["app"],
  "tasks": {
    "build": { "env": ["NEXT_PUBLIC_*"], "dependsOn": ["^build", "codegen", "typecheck"] },
    "typecheck": { "env": ["NEXT_PUBLIC_*"] }
  }
}
```
Only variables read while a task runs belong here. apps/api lists just `NODE_ENV`; `AI_ENGINE_URL` and the other runtime vars are read by the server at boot, not by `build`. Use `passThroughEnv` for secrets a task needs that must not change the hash (none today).

## Put package-specific config in a package turbo.json
**Why:** A root file full of `web#build` keys becomes a merge-conflict magnet. Package configs keep ownership local.
```jsonc
// ❌ root turbo.json
{ "tasks": { "@repo/web#build": { "env": ["NEXT_PUBLIC_*"] } } }
```
```jsonc
// ✅ packages/diagnosis-contract/turbo.json
{
  "extends": ["//"],
  "tags": ["shared"],
  "tasks": {
    "codegen": {
      "inputs": ["src/**", "scripts/**"],
      "outputs": ["schema/**", "py/src/diagnosis_contract/models.py"]
    }
  }
}
```

## Run only affected work in CI
**Why:** `--affected` skips packages that did not change, and it falls back to running everything on a shallow clone.
```bash
# ❌ full run on every PR, or a shallow checkout that silently runs everything
turbo run lint typecheck test build
```
```bash
# ✅ needs full history (fetch-depth: 0); can combine with --filter since 2.10
turbo run lint typecheck test build --affected
turbo run build --affected --filter=@repo/web
TURBO_SCM_BASE=$BASE_SHA turbo run test --affected   # merge_group or custom base
```
CI runs `--affected` on pull_request and merge_group, and everything on push to main. Check the selection with `turbo run build --affected --dry=json`.

## Use the remote cache with OIDC in CI
Not set up yet; CI runs without a remote cache. Add it once CI time matters.
**Why:** CI and laptops share artifacts, and OIDC avoids a long-lived `TURBO_TOKEN` secret.
```yaml
# later: job permissions contents: read, id-token: write; pin the action by SHA
- uses: vercel/setup-turborepo-remote-cache-action@v1.0.0
  with:
    team: ${{ vars.TURBO_TEAM }}
```
Set `"remoteCache": { "signature": true }` and `TURBO_REMOTE_CACHE_SIGNATURE_KEY` once more than one team writes to the cache.

## Enforce package boundaries with tags
**Why:** `turbo boundaries` fails on imports from outside a package and on undeclared dependencies. Tags block apps from importing apps. The feature is still experimental, so pin the turbo version.
```jsonc
// apps/web, apps/api, apps/ai-engine turbo.json
{ "extends": ["//"], "tags": ["app"] }
// packages/ui, packages/api-client, packages/diagnosis-contract turbo.json
{ "extends": ["//"], "tags": ["shared"] }
```
The root turbo.json has no tag rules yet, so today `pnpm turbo boundaries` (in CI) checks only imports and undeclared deps. Add the rules to make the tags bite:
```jsonc
// root turbo.json (not added yet)
{
  "boundaries": {
    "tags": {
      "app": { "dependents": { "deny": ["app", "shared"] } },
      "shared": { "dependencies": { "deny": ["app"] } }
    }
  }
}
```
packages/validators and packages/config have no turbo.json, so they carry no tag; give them `"shared"` when the rules land.

## Use input modes for codegen chains
Not used yet. Today `@repo/api-client#codegen` depends on `@repo/api#codegen` and runs with `"cache": false`, so it always regenerates.
**Why:** Since 2.10, `"mode": "jit"` hashes a task only after upstream codegen finishes, and `"mode": "dependencyOutputs"` treats a dependency's outputs as inputs, so dependents re-run only when the interface changes.
```jsonc
// later: re-typecheck consumers only when api-client's generated types change
{
  "tasks": {
    "typecheck": {
      "dependsOn": ["^codegen"],
      "inputs": [
        "$TURBO_DEFAULT$",
        { "mode": "dependencyOutputs", "globs": ["src/generated/**"], "from": ["^codegen"] }
      ]
    }
  }
}
```

## Bring Python into the graph with a package.json shim
**Why:** Native uv support needs `futureFlags.experimentalPythonWorkspaces` and may change. A tiny `package.json` per Python package is stable today and gives `--affected` coverage.
```jsonc
// ✅ apps/ai-engine/package.json (scripts trimmed)
{
  "name": "@repo/ai-engine",
  "private": true,
  "scripts": {
    "lint": "uv run ruff check . && uv run ruff format --check . && uv run lint-imports",
    "typecheck": "uv run pyright",
    "test": "uv run pytest -q"
  }
}
```
The shim has no dependency on `@repo/diagnosis-contract` yet, so a contract-only change does not mark ai-engine affected. Add `"devDependencies": { "@repo/diagnosis-contract": "workspace:*" }` to fix that. The Python half of diagnosis-contract runs through `@repo/diagnosis-contract`'s own `lint` and `test` scripts. Revisit the native flag once it leaves experimental.

## Sources
- https://turborepo.dev/docs/reference/configuration
- https://turborepo.dev/docs/reference/run
- https://turborepo.dev/docs/reference/boundaries
- https://turborepo.dev/docs/crafting-your-repository/constructing-ci
- https://turborepo.dev/docs/guides/ci-vendors/github-actions
- https://turborepo.dev/docs/guides/tools/python
- https://turborepo.dev/blog/2-10
- https://github.com/vercel/turborepo/releases
