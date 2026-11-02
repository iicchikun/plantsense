# Atomic structure for backend code

Backend "atoms" are not UI words. They are small units with one reason to change, composed upward: schemas and pure domain functions → outbound clients → services or jobs (use cases) → thin handlers → app composition. Each stack does this in its own idiomatic way. This is single responsibility plus functional core / imperative shell plus a light hexagonal boundary, grouped as vertical slices per feature.

## Group by feature, then by layer

**Why:** Vertical slices keep coupling high inside a feature and low between features; one change touches one folder.

```
❌ apps/api/src/{routes,services}/diagnoses.ts   # one feature spread over 2 folders
✅ apps/api/src/features/diagnoses/
     domain.ts       # pure: MAX_PHOTO_BYTES, sniffPhotoType
     service.ts      # use case: createDiagnosis (check, encode, ask ai-engine)
     rate-limit.ts   # createWindowLimiter (in-memory fixed window)
     routes.ts       # upload schema, createRoute, thin handler
   apps/api/src/clients/ai-engine.ts   # the only outbound client
   apps/api/src/http/                  # router, problem+json, logger, client IP
   apps/api/src/app.ts                 # createApp: middleware, routes, error handler
```

Request and response shapes come from `@repo/diagnosis-contract` and `@repo/validators`, not a local `schemas.ts`. Start in fewer files; split when a file passes ~300 lines or mixes two layers. No repositories in v1; they arrive with the database in phase 3.

## Keep the domain layer pure

**Why:** Functional core / imperative shell: pure functions need no mocks and hold most of the business rules.

```ts
// ❌ domain.ts reads the request or the env
export async function checkPhoto(c: Context) { const form = await c.req.formData(); }
// ✅ values in, values out
// The browser's Content-Type is a claim; the first bytes are the evidence
export const sniffPhotoType = (head: Uint8Array): PhotoMediaType | null =>
  SIGNATURES.find(({ bytes }) => bytes.every((b, i) => head[i] === b))?.type ?? null;
```

## Let the outbound client only talk to ai-engine

**Why:** One place for the service-token call to ai-engine makes it reviewable and swappable in tests.

```ts
// apps/api/src/clients/ai-engine.ts
export type AiEngine = { diagnose: (body: DiagnoseRequest) => Promise<DiagnoseResponse> };
// No retry: a repeat would bill the plant APIs and the model twice
export function createAiEngine({ url, token, timeoutMs }: AiEngineConfig): AiEngine {}
```

It POSTs JSON (`DiagnoseRequest`, base64 photos) to `/v1/diagnoses` with a bearer token and `AbortSignal.timeout`, validates the reply with `DiagnoseResponse`, and maps failures to `DomainError`. No business rules, no Hono context, no LLM or plant API calls.

## Put each use case in one service function

**Why:** The service is the unit you test for behaviour and, once a DB exists, the transaction boundary.

```ts
// apps/api/src/features/diagnoses/service.ts
// The one use case: check every photo, then ask the ai-engine
export async function createDiagnosis(aiEngine: AiEngine, files: readonly File[]): Promise<DiagnoseResponse> {
  const images = await Promise.all(files.map(encode));
  return aiEngine.diagnose({ images });
}
```

`encode` rejects a photo over `MAX_PHOTO_BYTES` (413 `photo_too_large`) or with unknown magic bytes (415 `unsupported_photo`) by throwing `DomainError`, then base64-encodes it. The service takes the `AiEngine` port as an argument, never a Hono context.

## Keep route handlers thin

**Why:** Handlers only translate HTTP ↔ use case; logic in handlers cannot be reused or tested alone.

```ts
// ❌ handler checks magic bytes inline and calls fetch itself
// ✅ apps/api/src/features/diagnoses/routes.ts
return router.openapi(postDiagnosisRoute, async (c) => {
  const { images } = c.req.valid("form");
  return c.json(await createDiagnosis(aiEngine, images), 200);
});
```

Body limit and rate limit are route middleware; errors are thrown as `DomainError` and turned into problem+json by `app.onError`.

## Compose the app in one place

**Why:** Hono recommends `app.route()` per feature instead of Rails-style controllers; one composition point makes middleware order visible.

```ts
// apps/api/src/app.ts
export function createApp({ env, aiEngine }: AppDeps) {
  const app = createRouter();
  app.use("*", requestId());
  app.route("/health", healthRoutes(env.GIT_SHA ?? "dev"));
  app.route("/v1/diagnoses", diagnosisRoutes({ aiEngine, trustedIpHeader: env.TRUSTED_IP_HEADER }));
  return app;
}
```

The typed client comes from the committed OpenAPI spec (`packages/api-client`), not Hono RPC, so routes need not be chained.

## Inject dependencies at the edge

**Why:** A light hexagonal boundary: core code takes ports (functions/interfaces), the shell wires real adapters.

```ts
// ❌ service.ts imports a client singleton
import { aiEngine } from "../../clients/ai-engine.js";
// ✅ server.ts builds the adapter, createApp passes it down
const app = createApp({ env, aiEngine: createAiEngine({ url, token, timeoutMs }) });
```

Tests pass a fake `AiEngine` object to `createApp`. Do not build full ports-and-adapters for everything; add a port only for external systems (ai-engine from the api; Plant.id, PlantNet, Perenual and the model providers inside ai-engine).

## Never import across features' internals

**Why:** Features talk through shared modules or packages, otherwise slices become a ball of mud.

```ts
// ❌ health/routes.ts imports diagnoses/domain.ts to reuse a helper
// ✅ move the helper to src/http/ or a package, then both import it
```

## Structure FastAPI the same way

**Why:** FastAPI's own guide splits routers per module and shares dependencies; jobs and clients keep routers thin. import-linter enforces the layer order `entrypoints → jobs → clients → core → contracts` (`pnpm --filter @repo/ai-engine lint`).

```
apps/ai-engine/src/ai_engine/
  settings.py                  # Settings (AIE_* env vars)
  contracts/                   # app-local models (ErrorResponse, HealthResponse); diagnosis models come from diagnosis_contract
  core/                        # pure: errors, photos, prompt, untrusted, cost, tokens
  clients/                     # http.py, plant_id.py, plantnet.py, perenual.py, gemini.py, openai_compat.py, claude.py (one module per vendor)
  jobs/                        # diagnose.py (one use case per file), assets.py (prompt loading)
  entrypoints/http/            # app.py (create_app), auth.py, deps.py, routers/diagnoses.py
apps/ai-engine/prompts/        # diagnose.system.v1.md … v3.md (current), versioned
```

```python
# entrypoints/http/routers/diagnoses.py: thin path operation
@router.post("/diagnoses", response_model=DiagnoseResponse, ...)
async def create_diagnosis(body: DiagnoseRequest, diagnosers: DiagnosersDep) -> DiagnoseResponse:
    return await diagnose(body.images, plant_id=diagnosers.plant_id,
                          plantnet=diagnosers.plantnet, reconcile=diagnosers.reconcile,
                          care_lookup=diagnosers.care_lookup)

# jobs/diagnose.py: photo specialists in parallel, then Perenual by species name,
# then the configured model (Groq, then Gemini on outages) reconciles
async with asyncio.TaskGroup() as tg:
    plant_id_task = tg.create_task(
        _attempt("Plant.id", (lambda: plant_id(photos)) if plant_id else None)
    )
    plantnet_task = tg.create_task(
        _attempt("PlantNet", (lambda: plantnet(photos)) if plantnet else None)
    )
...
species = best_species(plant_id_outcome, plantnet_outcome)  # None below MIN_SPECIES_PROBABILITY
perenual = await _care_outcome(care_lookup, species)        # gets the name only, never photos
```

The job takes plain async callables, not client objects; `deps.py` binds API keys with `functools.partial` and passes `None` for a specialist without a key (`care_lookup` too). Clients are thin `httpx` (or google-genai, openai or Anthropic SDK) wrappers with their URLs as module constants (`PLANT_ID_URL`); rules live in `core/`, ordering lives in the job.

## Sources

- https://hono.dev/docs/guides/best-practices
- https://fastapi.tiangolo.com/tutorial/bigger-applications/
- https://import-linter.readthedocs.io/en/stable/contract_types.html#layers
- https://elixirforum.com/t/boundaries-by-gary-bernhardt-ruby-conf-2012/13145
- https://milanjovanovic.tech/blog/vertical-slice-architecture
