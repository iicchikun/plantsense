# pnpm workspaces (pnpm 11)

Target: pnpm 11.x on Node 24 LTS (pnpm 11 requires Node 22+). Since pnpm 11, almost all settings live in `pnpm-workspace.yaml`. `.npmrc` holds only registry and auth settings.

## Pin pnpm and Node in the root package.json
**Why:** Every dev, CI job and Vercel build must resolve the same lockfile with the same pnpm.
```jsonc
// ❌ no pin, so each machine uses whatever pnpm it has
{ "name": "plantsense", "private": true }
```
```jsonc
// ✅ pnpm/action-setup and Vercel both read packageManager
{
  "name": "plantsense",
  "private": true,
  "packageManager": "pnpm@11.28.2",
  "engines": { "node": ">=24" }
}
```

## Put pnpm settings in pnpm-workspace.yaml, not package.json or .npmrc
**Why:** pnpm 11 no longer reads the `pnpm` field in package.json, and `.npmrc` only keeps registry and auth settings.
```jsonc
// ❌ package.json: ignored by pnpm 11
{ "pnpm": { "overrides": { "undici": "^7.0.0" } } }
```
```yaml
# ✅ pnpm-workspace.yaml
packages:
  - "apps/*"
  - "packages/*"
overrides:
  undici: ^7.0.0
```
Run `pnpx codemod run pnpm-v10-to-v11` when you upgrade an older config.

## Keep one lockfile at the repo root
**Why:** One lockfile gives one dependency graph. Turborepo hashes it and Vercel uses it to skip unaffected projects.
```bash
# ❌ installing inside an app creates a second lockfile
cd apps/web && pnpm install --ignore-workspace
```
```bash
# ✅ always install from the root and target a package with --filter
pnpm add zod --filter @repo/validators
pnpm install --frozen-lockfile   # CI
```

## Link internal packages with workspace:*
**Why:** `workspace:*` always resolves to the local package and fails if it is missing, so it never pulls a same-named package from npm.
```jsonc
// ❌ a semver range can resolve to the registry
{ "dependencies": { "@repo/ui": "^0.1.0" } }
```
```jsonc
// ✅
{ "dependencies": { "@repo/ui": "workspace:*", "@repo/validators": "workspace:*" } }
```

## Share external versions through catalogs
**Why:** Catalogs keep zod, typescript and similar packages on one version across all apps, and an upgrade is a one-line diff.
```jsonc
// ❌ versions drift per app
// apps/web/package.json:  "zod": "^4.1.0"
// apps/api/package.json:  "zod": "^4.0.5"
```
```yaml
# ✅ pnpm-workspace.yaml
catalogMode: strict          # pnpm add must use a catalog version
catalog:
  typescript: ~6.0.3
  zod: ^4.6.7
  "@tanstack/react-query": ^5.104.3
catalogs:
  react-web:                 # named catalog for React and its types
    react: ^19.3.0
    react-dom: ^19.3.0
```
```jsonc
// apps/web/package.json
{ "dependencies": { "zod": "catalog:", "react": "catalog:react-web" } }
// packages/ui: React as a peer (plus a catalog devDependency for its tests)
{ "peerDependencies": { "react": ">=19.2", "react-dom": ">=19.2" } }
```

## Turn on strictPeerDependencies
**Why:** The default is `false`, so a broken peer such as React 19 vs a component library built for React 18 only shows a warning, and nobody reads warnings.
```yaml
# ✅ pnpm-workspace.yaml
strictPeerDependencies: true
peerDependencyRules:
  allowedVersions:
    "some-lib>react": "19"   # document why next to each exception in the PR
```

## Allow a peer exception only with a reason and a check
**Why:** `eslint-config-next` 16.4 pulls in eslint-plugin-react, -import and -jsx-a11y, whose peer ranges stop at ESLint 9, and `openapi-typescript` 7 declares TypeScript 5. Both work on our versions, but strict peers would block the install.
```yaml
# ✅ pnpm-workspace.yaml: one line per exception, each verified by lint/codegen in CI
peerDependencyRules:
  allowedVersions:
    "eslint-plugin-react>eslint": "10"
    "eslint-plugin-import>eslint": "10"
    "eslint-plugin-jsx-a11y>eslint": "10"
    "openapi-typescript>typescript": "6"
```
Remove an exception as soon as upstream widens its range.

## Allow install scripts explicitly with allowBuilds
**Why:** pnpm 11 removed `onlyBuiltDependencies` and fails on unapproved dependency build scripts (`strictDepBuilds` defaults to true).
```yaml
# ❌ removed in pnpm 11
onlyBuiltDependencies: [esbuild]
```
```yaml
# ✅ pnpm-workspace.yaml: true runs the script, false skips it on purpose
allowBuilds:
  esbuild: true
  # ships prebuilt binaries; its postinstall is only a fallback
  unrs-resolver: false
```

## Keep the supply-chain delay on
**Why:** pnpm 11 defaults `minimumReleaseAge` to 1440 minutes (1 day), which blocks most hijacked releases that get pulled within hours.
```yaml
# ❌ turning the guard off for convenience
minimumReleaseAge: 0
```
```yaml
# ✅ pnpm-workspace.yaml: keep the default, exempt only our own scope
minimumReleaseAge: 1440
minimumReleaseAgeExclude:
  - "@repo/*"
```

## Add dependencies to the package that uses them
**Why:** pnpm's strict `node_modules` layout means an import only works if that package declares the dependency. Root deps are for repo tooling only.
```bash
# ❌ adds date-fns to the root, then apps/web "works" by accident
pnpm add -w date-fns
```
```bash
# ✅
pnpm add date-fns --filter @repo/web
pnpm add -D -w turbo prettier   # repo tooling only
```

## Sources
- https://pnpm.io/blog/releases/11.0
- https://pnpm.io/migration
- https://pnpm.io/catalogs
- https://pnpm.io/settings/peer-dependencies
- https://pnpm.io/settings
- https://dev.classmethod.jp/en/articles/pnpm-v10-to-v11-migration-docker-ci/
