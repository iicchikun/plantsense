# Shared config, internal packages, boundaries, env

Targets: TypeScript 6.0.x (stay on 6 until typescript-eslint supports TS 7; TS 7.0 went GA in July 2026 without a stable programmatic API), ESLint 10 (flat config only), typescript-eslint 8 with `projectService`, Prettier 3.

## Ship all presets from packages/config
**Why:** One place to change strictness, lint rules and formatting for every TS package.
```
packages/config/
  package.json          # "name": "@repo/config"
  tsconfig/base.json          # strict, ES2024, module preserve + bundler, verbatimModuleSyntax, types []
  tsconfig/nextjs.json        # extends base, DOM libs, jsx preserve, noEmit (apps/web)
  tsconfig/node.json          # extends base, module nodenext, types node (apps/api)
  tsconfig/library.json       # extends node, declaration + maps (compiled packages)
  tsconfig/react-library.json # extends base, DOM libs, jsx react-jsx (packages/ui)
  eslint/base.js  eslint/next.js  eslint/react.js
  prettier/index.js           # printWidth 100, double quotes, trailing commas
```
```jsonc
// packages/config/package.json
{
  "name": "@repo/config",
  "private": true,
  "type": "module",
  "exports": {
    "./tsconfig/*.json": "./tsconfig/*.json",
    "./eslint/*": "./eslint/*.js",
    "./prettier": "./prettier/index.js"
  }
}
```

## Extend the preset and set types explicitly
**Why:** TS 6 defaults `types` to `[]` and deprecates `baseUrl` and `moduleResolution: node`, so old copy-pasted tsconfigs break.
```jsonc
// ❌ apps/api/tsconfig.json
{ "compilerOptions": { "baseUrl": ".", "moduleResolution": "node", "paths": { "@/*": ["src/*"] } } }
```
```jsonc
// ✅ apps/api/tsconfig.json (outDir lives in tsconfig.build.json, which also drops tests)
{
  "extends": "@repo/config/tsconfig/node.json",
  "compilerOptions": { "types": ["node"] },
  "include": ["src", "scripts"]
}
```

## Use ESLint flat config with defineConfig in every package
**Why:** ESLint 10 removed eslintrc and looks up the config from each linted file's directory, so each package needs its own `eslint.config.js`.
```js
// ❌ .eslintrc.json: ignored by ESLint 10
```
```js
// ✅ packages/config/eslint/base.js
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import { defineConfig } from "eslint/config";

export default defineConfig(
  { ignores: ["dist/**", ".next/**", "coverage/**", "src/generated/**", "*.config.*"] },
  js.configs.recommended,
  tseslint.configs.recommendedTypeChecked,
  { languageOptions: { parserOptions: { projectService: true } } },
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/no-floating-promises": "error",
    },
  },
);
```
```js
// ✅ apps/web/eslint.config.js (packages/ui uses eslint/react, the rest eslint/base)
import next from "@repo/config/eslint/next";
export default next;
```

## Reference the shared Prettier config by name
**Why:** One formatter style, and no per-app `.prettierrc` drift.
```jsonc
// ✅ root package.json
{ "prettier": "@repo/config/prettier" }
```

## Choose just-in-time or compiled for each internal package
**Why:** Just-in-time packages export `.ts` source and need a bundler. Node cannot run TypeScript from inside `node_modules`, and Turbo cannot cache a build that does not exist.
```jsonc
// ✅ JIT: packages/ui, consumed only by apps/web (listed in transpilePackages)
{
  "name": "@repo/ui",
  "exports": { "./atoms": "./src/atoms/index.ts", "./tokens": "./src/tokens/tokens.ts", "./lib/utils": "./src/lib/utils.ts" }
}
```
```jsonc
// ✅ compiled: packages/validators (same shape for diagnosis-contract and api-client)
{
  "name": "@repo/validators",
  "type": "module",
  "exports": { ".": { "types": "./src/index.ts", "default": "./dist/index.js" } },
  "scripts": { "build": "tsc -p tsconfig.build.json" }
}
```
Rule of thumb: anything apps/api imports at runtime is compiled, because apps/api runs plain `tsc` output on Node.

## Never import an app from another app or package
**Why:** Apps are deploy units. Code shared between them belongs in a package, or Vercel and Fly builds pull in each other's source.
```ts
// ❌ apps/web/src/features/diagnosis/organisms/photo-picker.tsx
import { MAX_PHOTO_BYTES } from "../../../../../api/src/features/diagnoses/domain";
```
```ts
// ✅ shared limits live in a package, depended on with workspace:*
import { MAX_PHOTOS } from "@repo/diagnosis-contract";
```
Enforced by `turbo boundaries` (see turborepo.md) and by depending only through package.json.

## Use subpath imports instead of paths inside packages
**Why:** JIT packages do not support `compilerOptions.paths`. Node subpath imports (`#`) work in TS and in bundlers. Inside packages/ui, relative imports are enough today.
```jsonc
// ❌ packages/ui/tsconfig.json: consumers compiling the source do not see this alias
{ "compilerOptions": { "paths": { "@repo/ui/*": ["./src/*"] } } }
```
```jsonc
// ✅ packages/ui/package.json, if an alias is ever needed
{ "imports": { "#lib/*": "./src/lib/*.ts" } }
```
Apps may use `paths` (apps/web maps `@/*` to `src/*`), because their own bundler reads their tsconfig.

## Validate env at startup, per app
**Why:** A missing `AI_ENGINE_TOKEN` must crash on boot, not on the first diagnosis.
```ts
// ✅ apps/web/src/lib/env.ts: the only web var is public, read by the browser
export const env = createEnv({
  client: { NEXT_PUBLIC_API_URL: z.url() },
  experimental__runtimeEnv: { NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL },
  emptyStringAsUndefined: true,
});
```
```ts
// ✅ apps/api/src/env.ts (trimmed): the only place that reads process.env; fails fast at boot
const Env = z.object({
  PORT: z.coerce.number().int().default(8890),
  AI_ENGINE_URL: z.url(),
  // Same value as AIE_SERVICE_TOKEN in apps/ai-engine
  AI_ENGINE_TOKEN: z.string().min(16),
  AI_ENGINE_TIMEOUT_MS: z.coerce.number().int().positive().default(100_000),
});
export const env: Env = parseEnv(process.env);
```
```python
# ✅ apps/ai-engine/src/ai_engine/settings.py (trimmed): AIE_* vars, secrets as SecretStr
class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="AIE_", env_file=".env", env_ignore_empty=True)
    service_token: SecretStr
    llm_provider: LlmProvider = "gemini"  # or "openai_compatible", "claude"
    gemini_api_key: SecretStr | None = None  # required for the chosen provider, checked at startup
    anthropic_api_key: SecretStr | None = None
    # Each specialist is skipped while its key is unset
    plant_id_api_key: SecretStr | None = None
    plantnet_api_key: SecretStr | None = None
    perenual_api_key: SecretStr | None = None  # care facts by species name, never photos
```
Commit `.env.example` per app, never `.env`. If a turbo task reads the variable at build or test time (as `next build` inlines `NEXT_PUBLIC_*`), add it to that app's `turbo.json` `env` list in the same commit.

## Sources
- https://turborepo.dev/docs/core-concepts/internal-packages
- https://nextjs.org/docs/app/api-reference/config/next-config-js/transpilePackages
- https://eslint.org/blog/2026/02/eslint-v10.0.0-released/
- https://eslint.org/docs/next/use/migrate-to-10.0.0
- https://typescript-eslint.io/getting-started/
- https://typescript-eslint.io/blog/project-service
- https://github.com/typescript-eslint/typescript-eslint/issues/12518
- https://infoq.com/news/2026/08/typescript-7-released/
- https://blog.openreplay.com/whats-new-typescript-6-0/
- https://env.t3.gg/docs/nextjs
