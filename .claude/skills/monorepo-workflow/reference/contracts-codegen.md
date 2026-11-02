# Cross-language contracts and drift checks

Two contracts, both generated from one source:
1. **REST**: `apps/api` (Hono + @hono/zod-openapi) → `packages/api-client/openapi.json` → TS client (`packages/api-client/src/generated/schema.ts`), used by apps/web. ai-engine gets no generated client; it never calls the api.
2. **Diagnosis**: `packages/diagnosis-contract` Zod schemas (imported directly by TS) → `schema/diagnosis-contract.json` → Pydantic models (`packages/diagnosis-contract/py/src/diagnosis_contract/models.py`, package `diagnosis_contract`), used by apps/ai-engine. This also carries the internal api → ai-engine body (`DiagnoseRequest`, `DiagnoseResponse`).

Generated files are committed, and CI fails if regenerating changes them.

## Emit the OpenAPI spec as a committed file
**Why:** A committed spec makes contract changes visible in review, and the client is built from the same bytes.
```ts
// ❌ client generated from a running server URL in CI
// npx openapi-typescript https://api-staging.example.com/doc -o schema.d.ts
```
```ts
// ✅ apps/api/scripts/emit-openapi.ts (the api's "codegen" script)
const app = createApp({ env: { NODE_ENV: "development", WEB_ORIGINS: ["http://localhost:3400"] }, aiEngine: fakeAiEngine });
const doc = app.getOpenAPI31Document({ openapi: "3.1.0", info: openApiInfo });
const out = new URL("../../../packages/api-client/openapi.json", import.meta.url);
await writeFile(out, JSON.stringify(doc, null, 2) + "\n");
```
```jsonc
// ✅ packages/api-client/turbo.json: emit the spec first, then generate
{ "tasks": { "codegen": { "dependsOn": ["@repo/api#codegen"], "cache": false, "outputs": ["src/generated/**"] } } }
```

## Generate the TS client from the spec, never hand-write it
**Why:** Types from the spec catch a renamed field at compile time in web.
```ts
// ❌ apps/web hand-rolled type
type Diagnosis = { healthy: boolean; issues: string[] };
```
```jsonc
// ✅ packages/api-client/package.json
{ "scripts": { "codegen": "openapi-typescript openapi.json -o src/generated/schema.ts" } }
```
```ts
// ✅ packages/api-client/src/index.ts
import createClient, { type ClientOptions } from "openapi-fetch";
import type { components, paths } from "./generated/schema.js";
export const createApiClient = (baseUrl: string, options: Omit<ClientOptions, "baseUrl"> = {}) =>
  createClient<paths>({ baseUrl, ...options });
```
apps/web builds one `browserApi` from it in `src/lib/api/browser.ts`.

## Keep diagnosis-contract schemas in Zod and generate the rest
**Why:** ai-engine builds the diagnosis result in Python (the configured model's JSON output, Groq first with Gemini as fallback, is validated into these models), and api and web validate and render it in TS. One source keeps both sides in sync.
```ts
// ✅ packages/diagnosis-contract/src/diagnosis.ts: no numeric or length limits, since the model fills it from its JSON Schema
export const Issue = z
  .strictObject({
    name: z.string(),
    likelihood: Likelihood,
    evidence: z.string().describe("What in the photos points to this issue."),
    specialist_agreement: SpecialistAgreement,
  })
  .meta({ id: "Issue" });
```
```bash
# ✅ Zod 4 → schema/diagnosis-contract.json (scripts/emit-json-schema.ts) → datamodel-codegen → py/src/diagnosis_contract/models.py
pnpm --filter @repo/diagnosis-contract codegen
```
Add a new schema to `src/registry.ts` (`contractSchemas`) or it is not emitted. Python imports the generated models as `from diagnosis_contract import Diagnosis, DiagnoseRequest`.

## Fail CI when generated code drifts
**Why:** Someone will change a route or a schema and forget to regenerate. The diff check catches it before merge.
```yaml
# ✅ .github/workflows/ci.yml job "contracts"
- run: pnpm turbo run codegen --filter=@repo/api-client --filter=@repo/diagnosis-contract
# git status, not git diff, so new untracked files fail too
- run: test -z "$(git status --porcelain -- packages/api-client packages/diagnosis-contract)" || { git status --porcelain; exit 1; }
```
The api-client filter also runs `@repo/api#codegen` through its `dependsOn`, so a route change without a regenerated `openapi.json` fails here.

## Change a contract additively first
**Why:** web, api and ai-engine deploy on different schedules. A removed field breaks whichever side ships last.
```text
❌ one PR: rename issue.likelihood → issue.confidence in diagnosis-contract, ai-engine, api, web
✅ PR 1 feat(diagnosis-contract): add issue.confidence (likelihood kept, marked deprecated)
   PR 2 feat(ai-engine/jobs): fill confidence in diagnose
   PR 3 feat(web): read confidence
   PR 4 refactor(diagnosis-contract)!: remove issue.likelihood after consumers ship
```
Mark the old field `deprecated: true` in its schema so it shows in the spec and the JSON Schema.

## Version the public API path
**Why:** An open browser tab keeps running the old web bundle after a deploy, so old request and response shapes stay in use for a while.
```ts
// ✅ apps/api/src/app.ts
app.route("/v1/diagnoses", diagnosisRoutes({ aiEngine, trustedIpHeader: env.TRUSTED_IP_HEADER }));
// add /v2 only for a breaking change that cannot ship side by side
```
ai-engine's internal `POST /v1/diagnoses` has one caller (`apps/api/src/clients/ai-engine.ts`). Still change it additively, because api and ai-engine deploy separately.

## Sources
- https://openapi-ts.dev/openapi-fetch/
- https://www.npmjs.com/package/openapi-fetch
- https://martinfowler.com/bliki/ParallelChange.html
- https://turborepo.dev/docs/reference/configuration
- https://turborepo.dev/blog/2-10
