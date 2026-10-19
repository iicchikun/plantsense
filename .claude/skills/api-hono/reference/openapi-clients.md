# Contract: Zod v4, OpenAPI spec, docs, generated client, diagnosis-contract

Pinned: `zod` ^4.6.7, `@hono/zod-openapi` ~1.6 (peer `zod ^4`, `hono >=4.10`), `@scalar/hono-api-reference` ~0.12, `openapi-typescript` ^7.13 + `openapi-fetch` ~0.17.

## Install exactly one copy of zod in the workspace
**Why:** `@hono/zod-openapi` extends one zod instance; a second copy breaks `.openapi()` and `instanceof` checks.
```yaml
# ❌ apps/api has zod@4.6, packages/validators has zod@3.25
# ✅ pnpm-workspace.yaml (catalogMode: strict)
catalog:
  zod: ^4.6.7
```
Every package depends on `"zod": "catalog:"`. Packages import `import * as z from "zod"`; route files in apps/api import `z` from `@hono/zod-openapi`.

## Write Zod 4 syntax, not Zod 3
**Why:** Zod 4 deprecated the method formats and replaced `message`/`errorMap`.
```ts
// ❌ Zod 3 style
z.string().url({ message: 'Bad URL' })
z.object({ ... }).strict()
z.record(z.number())
err.flatten()

// ✅ Zod 4
z.url({ error: 'Bad URL' })
z.strictObject({ ... })
z.record(z.string(), z.number())
z.treeifyError(err)
```
Also: `.default()` must match the output type (use `.prefault()` for the old behavior), `z.nativeEnum` is deprecated in favor of `z.enum`, `.merge()` is deprecated in favor of `.extend()`, `z.uuid()` is strict RFC (use `z.guid()` for loose ids).

## Keep packages/validators framework-free
**Why:** apps/web imports the `Problem` type to read api errors; it must not pull in Hono.
```ts
// ❌ packages/validators imports from '@hono/zod-openapi'
// ✅ packages/validators/src/problem.ts
export const Problem = z.object({
  type: z.string(), title: z.string(), status: z.int(), detail: z.string().optional(),
  code: z.string().optional(),
  errors: z.array(z.strictObject({ path: z.string(), message: z.string() })).optional(),
})
```
validators holds only `Problem` and `HealthResponse`. Upload limits are not here: `MAX_PHOTOS` is in `@repo/diagnosis-contract` (web uses it too), `MAX_PHOTO_BYTES` in apps/api `features/diagnoses/domain.ts`. Schemas get an OpenAPI component name from `.meta({ id: 'Name' })` (as diagnosis-contract does); unnamed ones are inlined.

## Define every route with createRoute and full responses
**Why:** undeclared responses become `unknown` in the generated client.
```ts
// apps/api/src/features/diagnoses/routes.ts
const postDiagnosisRoute = createRoute({
  method: 'post',
  path: '/',
  tags: ['diagnoses'],
  request: { body: { required: true, content: { 'multipart/form-data': { schema: DiagnosisUpload } } } },
  responses: {
    200: jsonResponse(DiagnoseResponse, 'The diagnosis and what each specialist reported'),
    413: problemResponse('A photo or the whole upload is too large'),
    415: problemResponse('A file is not a JPEG or PNG'),
    422: problemResponse('Invalid upload, or the photos could not be analysed'),
    429: problemResponse('Too many checks from this address'),
    502: problemResponse('The diagnosis service failed'),
    503: problemResponse('The diagnosis service is unavailable'),
    504: problemResponse('The diagnosis took too long'),
  },
})
```
`jsonResponse` and `problemResponse` live in `apps/api/src/http/responses.ts`. Set `body.required: true`; the default is `false`, so an empty body would pass.

## Emit OpenAPI 3.1 from code and commit the file
**Why:** the client regenerates from a reviewed file, and CI catches contract drift.
```ts
// apps/api/scripts/emit-openapi.ts: createApp with a fake aiEngine, then
const doc = app.getOpenAPI31Document({ openapi: '3.1.0', info: openApiInfo })
// writes packages/api-client/openapi.json
```
Run `pnpm codegen` (or `pnpm --filter @repo/api-client codegen`, which depends on `@repo/api#codegen`) and commit `openapi.json` and `src/generated/schema.ts` together. CI's `contracts` job reruns codegen and fails if `packages/api-client` changes.

## Serve docs with Scalar outside production only
**Why:** public docs widen the attack surface (OWASP API9) and leak internal routes.
```ts
// apps/api/src/app.ts
if (env.NODE_ENV !== 'production') {
  app.doc31('/openapi.json', { openapi: '3.1.0', info: openApiInfo })
  app.get('/docs', Scalar({ url: '/openapi.json' }))
}
```
In production the committed `packages/api-client/openapi.json` is the only spec. Docs behind auth come later, with accounts. `apiReference` is a deprecated alias of `Scalar`.

## Generate the TypeScript client into packages/api-client
**Why:** web gets typed paths and bodies without importing server code.
```bash
pnpm --filter @repo/api-client codegen   # openapi-typescript openapi.json -o src/generated/schema.ts
```
```ts
// packages/api-client/src/index.ts
export const createApiClient = (baseUrl: string, options: Omit<ClientOptions, 'baseUrl'> = {}) =>
  createClient<paths>({ baseUrl, ...options })
// apps/web: browserApi.POST('/v1/diagnoses', { body: form })
```
Never hand-edit generated files; regenerate in the same PR as the contract change.

## Share the diagnosis result through packages/diagnosis-contract
**Why:** ai-engine produces the result and apps/api returns it; one Zod source keeps the TypeScript and Python shapes equal.
```ts
// ❌ apps/api redeclares the result shape it expects back from ai-engine
// ✅ apps/api/src/clients/ai-engine.ts
const parsed = DiagnoseResponse.safeParse(await res.json())
if (!parsed.success) throw new DomainError(502, 'diagnosis_invalid', 'The diagnosis came back malformed')
```
The contract holds `DiagnoseRequest` (api → ai-engine: `images` as base64 `EncodedPhoto`s), `DiagnoseResponse` (`{ diagnosis, sources }`) and `MAX_PHOTOS`. `pnpm --filter @repo/diagnosis-contract codegen` emits `schema/diagnosis-contract.json` and generates the Pydantic models in `py/src/diagnosis_contract/models.py`; CI fails on drift. ai-engine never calls apps/api, so there is no Python client for this spec.

## Version the API in the path and only add inside a version
**Why:** web and api deploy separately, so an old web build keeps calling old shapes during a rollout.
```ts
// ❌ rename `issues` to `findings` in /v1
// ✅ add `findings`, mark `issues` deprecated: true in the schema, remove only in /v2
```

## Sources
- https://zod.dev/v4/changelog
- https://zod.dev/error-customization
- https://zod.dev/v4/versioning
- https://github.com/honojs/middleware/blob/main/packages/zod-openapi/README.md
- https://jsr.io/@hono/zod-openapi/dependencies
- https://github.com/scalar/scalar/tree/main/integrations/hono
- https://openapi-ts.dev/openapi-fetch/
- https://www.infoq.com/news/2025/08/zod-v4-available
