# Hono app: structure, middleware, errors, uploads, tests

Pinned: `hono` ~4.13, `@hono/node-server` 2.x, `@hono/zod-openapi` ~1.6. Hono 5 is RC only (5.0.0-rc.1, Oct 2026) with no published migration guide; stay on 4.x until 5.0.0 is GA and its notes are read.

## Use OpenAPIHono everywhere, not plain Hono
**Why:** `OpenAPIHono` cannot see routes inside a plain `Hono` sub-app, so they silently vanish from the spec and the generated client.
```ts
// ❌ plain Hono sub-app: missing from openapi.json
const diagnoses = new Hono().post('/', handler)

// ✅ apps/api/src/features/health/routes.ts
export const healthRoutes = (release: string) =>
  createRouter().openapi(getHealthRoute, (c) =>
    c.json({ status: 'ok' as const, service: 'api', version: release }, 200))
```
`createRouter()` in `apps/api/src/http/router.ts` wraps `new OpenAPIHono<AppEnv>({ defaultHook })`.

## Mount one route module per feature with app.route()
**Why:** small route modules keep handlers thin and cut TypeScript check time as the app grows.
```ts
// apps/api/src/app.ts, inside createApp({ env, aiEngine })
app.route('/health', healthRoutes(env.GIT_SHA ?? 'dev'))
app.route('/v1/diagnoses', diagnosisRoutes({ aiEngine, trustedIpHeader: env.TRUSTED_IP_HEADER }))
```
Route modules are factories that take their deps from `createApp`; don't import `env` or build clients inside them. Use `:param` in the parent `.route()` path and `{param}` only inside `createRoute` paths.

## Type the context once with an AppEnv
**Why:** `c.var.log` should be typed in every module without casts.
```ts
// apps/api/src/http/env.ts
export type AppEnv = {
  Variables: {
    requestId: string
    log: Logger
  }
}
// ❌ const log = c.get('log') as any
// ✅ new OpenAPIHono<AppEnv>() and createMiddleware<AppEnv>(...)
```

## Register middleware in a fixed order
**Why:** later middleware depends on earlier ones (request id before logs, CORS before limits, limits before body parsing).
```ts
// apps/api/src/app.ts
app.use('*', requestId())                    // hono/request-id
app.use('*', requestLogger)                  // pino child logger with requestId
app.use('*', secureHeaders())                // hono/secure-headers
app.use('*', cors({ origin: env.WEB_ORIGINS }))
// Photo uploads set their own, larger limit
app.use('*', except('/v1/diagnoses', bodyLimit({ maxSize: 100 * 1024 })))
// routes, docs (non-production), then app.notFound + app.onError
```
Inside `diagnosisRoutes` the order is: route body limit → per-IP rate limit → form validation → handler. Keep `except()` on the global limit; stacked body limits apply the smaller one, so the upload would hit 100 KB.

## Keep handlers thin: parse, call one use case, map the result
**Why:** handlers are the composition edge; rules live in `domain.ts`, `service.ts` and the client so they are testable without HTTP.
```ts
// ❌ magic-byte checks and the ai-engine fetch inside the handler
router.openapi(postDiagnosisRoute, async (c) => { const res = await fetch(env.AI_ENGINE_URL, ...) })

// ✅ apps/api/src/features/diagnoses/routes.ts
return router.openapi(postDiagnosisRoute, async (c) => {
  const { images } = c.req.valid('form')
  c.var.log.info({ photos: images.length, bytes: images.reduce((n, f) => n + f.size, 0) }, 'diagnose')
  return c.json(await createDiagnosis(aiEngine, images), 200)   // service.ts does the checks and the call
})
```
Always pass the status to `c.json(body, status)` so the typed response matches the route.

## Throw HTTPException or domain errors, map them in one onError
**Why:** one error shape (RFC 9457 problem+json) for web and every future client; no stack traces leak.
```ts
// ❌ return c.json({ error: e.message }, 500)

// ✅ apps/api/src/app.ts
app.notFound((c) => problem(c, 404, 'not_found', 'Route not found'))
app.onError((err, c) => {
  if (err instanceof DomainError) return problem(c, err.status, err.code, err.message)
  if (err instanceof HTTPException) return problem(c, err.status, 'http_error', err.message)
  c.var.log.error({ err }, 'unhandled')
  return problem(c, 500, 'internal', 'Internal Server Error')
})
```
`problem(c, status, code, title, errors?)` and `DomainError(status, code, message)` live in `apps/api/src/http/problem.ts`; `type` is `https://errors.plantsense.dev/<code>`. Set headers on `c` before throwing (as the rate limiter does with `retry-after`); `problem()` uses `c.body`, so they survive. `err.getResponse()` would drop them.

## Return 422 from one shared validation hook
**Why:** every invalid request gets the same field-level error format.
```ts
// ❌ per-route ad-hoc checks that return 400 with different shapes
// ✅ apps/api/src/http/router.ts
defaultHook: (result, c) => {
  if (!result.success) {
    const errors = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    return problem(c, 422, 'validation_failed', 'Invalid request', errors)
  }
}
```
Header keys in request schemas must be lowercase (`authorization`, not `Authorization`).

## Set body limits per route and check photo bytes
**Why:** unbounded bodies are an easy DoS (OWASP API4), and a `Content-Type: image/jpeg` header proves nothing about the file.
```ts
// ✅ global 100 KB; only the upload gets more, derived from the shared limits
router.use('/', bodyLimit({
  maxSize: MAX_PHOTOS * MAX_PHOTO_BYTES + 64 * 1024,
  onError: (c) => problem(c, 413, 'upload_too_large', 'The upload is too large'),
}))
```
`MAX_PHOTOS` (3) comes from `@repo/diagnosis-contract`; `MAX_PHOTO_BYTES` (4 MB) and `sniffPhotoType` live in `features/diagnoses/domain.ts`. Count is checked by the schema (`images` min 1, max `MAX_PHOTOS`, else 422). Each file, in `encode()` in `features/diagnoses/service.ts`: over `MAX_PHOTO_BYTES` → 413 `photo_too_large`; magic bytes not JPEG (`ff d8 ff`) or PNG (`89 50 4e 47 0d 0a 1a 0a`) → 415 `unsupported_photo`. Never trust the declared type or file name, and reject before anything goes to ai-engine. The api does not re-encode or strip EXIF; the browser's canvas re-encode does.

Multipart `images` arrives as one `File` or an array, so normalise it before validating:
```ts
const Photo = z.instanceof(File).openapi({ type: 'string', format: 'binary' })
images: z.preprocess((v: unknown) => (Array.isArray(v) ? v : [v]), z.array(Photo).min(1).max(MAX_PHOTOS))
```

## Pick OpenAPI clients over Hono RPC for this monorepo
**Why:** one committed `openapi.json` is a reviewed, language-neutral contract; `typeof app` ties web to server internals.
```ts
// ❌ export type AppType = typeof app, imported by apps/web
// ✅ apps/web imports createApiClient from @repo/api-client (generated from openapi.json)
```
RPC (`hc<typeof app>`) is fine for internal scripts and tests only.

## Test routes with app.request and a faked ai-engine client
**Why:** `app.request` runs the full middleware stack without a network server; injecting a fake `AiEngine` keeps tests fast, free and offline.
```ts
// apps/api/src/features/diagnoses/routes.test.ts
const calls: DiagnoseRequest[] = []
const aiEngine: AiEngine = { diagnose: (body) => { calls.push(body); return Promise.resolve(diagnoseResponse()) } }
const app = createApp({ env, aiEngine })

const form = new FormData()
form.append('images', new File(['<svg onload=alert(1)>'], 'x.jpg', { type: 'image/jpeg' }))
const res = await app.request('/v1/diagnoses', { method: 'POST', body: form, headers: { 'fly-client-ip': '10.0.0.1' } })
expect(res.status).toBe(415)
```
No `vi.mock`, msw or supertest: pass fakes through `createApp`. Use a fresh IP per test so the rate limiter doesn't leak between cases. Cover ai-engine errors by making the fake reject with a `DomainError`. Test the real client in `clients/ai-engine.test.ts` with `vi.spyOn(globalThis, 'fetch')`. Unit-test `domain.ts` and `rate-limit.ts` without Hono; `service.ts` is covered through the route tests. Shared fixtures live in `src/test/fixtures.ts`.

## Sources
- https://hono.dev/docs/guides/best-practices
- https://hono.dev/docs/api/exception
- https://hono.dev/docs/guides/testing
- https://hono.dev/docs/middleware/builtin/body-limit
- https://hono.dev/docs/middleware/builtin/combine
- https://github.com/honojs/middleware/blob/main/packages/zod-openapi/README.md
- https://github.com/honojs/hono/releases
