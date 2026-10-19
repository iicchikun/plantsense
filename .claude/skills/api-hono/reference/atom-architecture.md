# ATOM in apps/api: atomic layering and atomic changes

Backend ATOM is not atoms/molecules. It is the same idea in this stack's idiom: small single-purpose units composed upward, one function per use case, and small PRs that each leave CI green.

## Layer every feature the same way
**Why:** each layer has one job, so a rule has one obvious home and one test style.
```text
apps/api/src/
  features/
    health/
      routes.ts      # GET /health
    diagnoses/
      domain.ts      # pure: MAX_PHOTO_BYTES, sniffPhotoType (no I/O, no hono)
      rate-limit.ts  # createWindowLimiter, pure with an injectable clock
      service.ts     # createDiagnosis(aiEngine, files): size, magic bytes, base64, then aiEngine.diagnose
      routes.ts      # inline upload schema, createRoute, body + rate limit, thin handler
  clients/
    ai-engine.ts     # the only outbound client: token, timeout, DiagnoseResponse.safeParse
  http/              # router factory, problem + DomainError, responses, logger, AppEnv, client-ip
  test/fixtures.ts   # shared test data
  env.ts             # the only reader of process.env
  app.ts             # createApp({ env, aiEngine }): middleware order, .route() mounts, onError
  server.ts          # builds the real client, serve(), graceful shutdown
packages/validators          # Problem, HealthResponse; shared with web
packages/diagnosis-contract  # DiagnoseRequest, DiagnoseResponse, MAX_PHOTOS; shared with ai-engine and web
```
Schemas stay inline in `routes.ts`; split out a `schemas.ts` only when a schema is reused (no abstraction before its third use). No `repository.ts` in v1; it returns with the database in phase 3.

## Import only downward
**Why:** cycles and "routes building clients" are how business rules leak into HTTP.
```text
routes.ts  -> service.ts, domain.ts, rate-limit.ts, http/, diagnosis-contract, type AiEngine
service.ts -> domain.ts, http/problem.ts, diagnosis-contract, type AiEngine
domain.ts  -> diagnosis-contract only
clients/   -> http/problem.ts, diagnosis-contract (config passed in, never env.ts)
app.ts     -> features/*/routes.ts, http/
server.ts  -> env.ts, clients/, app.ts
features/x -> never features/y; share through http/ or a package
```
```ts
// ❌ features/diagnoses/routes.ts calls createAiEngine(...) or imports env
// ❌ features/diagnoses/domain.ts imports 'hono'
// ✅ diagnosisRoutes({ aiEngine, trustedIpHeader }) receives the client from createApp
```
Not lint-enforced inside the app; check it in review. `pnpm turbo boundaries` enforces package-level rules in CI.

## One function per use case
**Why:** the use case is visible in one place and can be tested by calling it with a faked client.
```ts
// apps/api/src/features/diagnoses/service.ts
export async function createDiagnosis(
  aiEngine: AiEngine,
  files: readonly File[],
): Promise<DiagnoseResponse> {
  const images = await Promise.all(files.map(encode))   // size, magic bytes, base64
  return aiEngine.diagnose({ images })                    // the only network call
}
```
The handler in `routes.ts` only calls `createDiagnosis(aiEngine, images)`. Add a new use case as a new exported function here, not inside a handler.

## Change the contract before its consumers
**Why:** ai-engine, apps/api and web all read `packages/diagnosis-contract` or `openapi.json`; none can use a field those lack.
```text
PR1 feat(diagnosis-contract): add optional care_steps to Issue   # Pydantic models regenerated
PR2 feat(ai-engine): populate care_steps in diagnose
PR3 feat(diagnoses): return care_steps                            # spec + api-client regenerated
PR4 feat(web): show care steps in IssueItem
```
Removals go in reverse: web stops reading, then the API stops sending, then the contract drops the field.

## Keep each commit green and single-purpose
**Why:** bisect and revert only work on commits that build and pass alone.
```text
feat(validators): add Problem and HealthResponse
feat(diagnoses): sniff photo type from magic bytes
feat(diagnoses): POST /v1/diagnoses forwards photos to ai-engine
fix(diagnoses): return 413 problem+json when the upload exceeds the body limit
test(diagnoses): cover ai-engine timeout as 504
chore(api-client): regenerate from openapi.json
```
A feature flag, not a long branch, hides half-built flows.

## Sources
- https://hono.dev/docs/guides/best-practices
- https://github.com/honojs/middleware/blob/main/packages/zod-openapi/README.md
