# Security and operations: OWASP, limits, logs, env, ai-engine

The current API list is OWASP API Security Top 10 **2023** (the 2025 release is the web app Top 10, not the API list). Ownership checks (API1 BOLA) return with accounts and scan history in phase 3.

## Whitelist accepted fields and returned fields (API3)
**Why:** loose schemas let unexpected fields through; over-returning leaks raw vendor payloads and internal ids.
```ts
// ❌ return c.json(await res.json(), 200) // whatever ai-engine sent
// ✅ the client parses with the strict contract, so the route returns only DiagnoseResponse fields
const parsed = DiagnoseResponse.safeParse(await res.json())
```
The upload schema reads only `images`; the contract schemas are `z.strictObject`, so extra fields fail validation.

## Rate limit by IP, stricter on costly flows (API4, API6)
**Why:** every `POST /v1/diagnoses` pays Plant.id, PlantNet and the diagnosis model and uses 2 of Perenual's 100 free requests a day; one script can burn the budget.
```ts
// ✅ apps/api/src/features/diagnoses/routes.ts: 20 checks per hour per IP
const limit = createWindowLimiter({ max: 20, windowMs: 60 * 60_000 })
const verdict = limit(clientIp(c, trustedIpHeader))
if (!verdict.ok) {
  c.header('retry-after', String(verdict.retryAfterS))
  throw new DomainError(429, 'rate_limited', 'Too many checks, try again later')
}
```
`createWindowLimiter` (`features/diagnoses/rate-limit.ts`) is our own fixed-window counter in a `Map`, pruned past 10,000 keys. It is per instance, which is fine for one v1 api machine; use a shared store before running more. `clientIp` (`http/client-ip.ts`) trusts only `TRUSTED_IP_HEADER` (for example `fly-client-ip`) when set, else the socket address; never trust `x-forwarded-for` from the client.

## Allow only known CORS origins
**Why:** reflecting any origin lets any site spend our diagnosis budget from a visitor's browser.
```ts
// ❌ cors({ origin: (o) => o })
// ✅ apps/api/src/app.ts
cors({ origin: env.WEB_ORIGINS })
```
`WEB_ORIGINS` is a comma-separated list; locally `http://localhost:3400`.

## Validate env once at boot and fail fast
**Why:** a missing secret should stop the deploy, not fail the first diagnosis.
```ts
// ❌ process.env.AI_ENGINE_TOKEN! scattered through the code
// ✅ apps/api/src/env.ts (excerpt)
const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(8890),
  AI_ENGINE_URL: z.url(),
  AI_ENGINE_TOKEN: z.string().min(16),
  AI_ENGINE_TIMEOUT_MS: z.coerce.number().int().positive().default(100_000),
  GIT_SHA: z.string().min(1).default('dev'),
})
export const env: Env = parseEnv(process.env)
```
Also `WEB_ORIGINS` (URLs, min 1) and optional `TRUSTED_IP_HEADER` (lowercase). Empty values count as unset. Only `env.ts` reads `process.env`; `createApp` takes `env` as a dep so tests pass a plain object. Keep `apps/api/.env.example` in sync.

## Log structured JSON with a request id, and redact secrets
**Why:** you need to join a user report to one request without leaking tokens or photos.
```ts
// ❌ c.var.log.info({ images }, 'upload') // bytes or base64 in logs
// ✅ apps/api/src/features/diagnoses/routes.ts: counts and sizes only
c.var.log.info({ photos: images.length, bytes: images.reduce((n, f) => n + f.size, 0) }, 'diagnose')
// http/logger.ts: redact: ['req.headers.cookie', 'req.headers.authorization', '*.token']
```
`requestLogger` adds a pino child logger with `requestId` and logs method, path, status and ms per request.

## Add OpenTelemetry and Sentry later (phase 2)
**Why:** one trace across web → api → ai-engine shows where a slow diagnosis went.
Not in v1 (V1_SCOPE.md cuts Sentry to phase 2; PLAN.md lists OpenTelemetry as later). When added: start the OTel Node SDK before importing the app, use `@hono/otel`'s `httpInstrumentationMiddleware` right after `requestId()`, propagate `traceparent` to ai-engine, and report errors to Sentry from `onError` only.

## Call ai-engine with a service token and a timeout, never retry
**Why:** a hung diagnosis must not hold api connections, and every retry pays the vendors again.
```ts
// ✅ apps/api/src/clients/ai-engine.ts
res = await fetch(new URL('/v1/diagnoses', url), {
  method: 'POST',
  headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
  body: JSON.stringify(body),                // DiagnoseRequest: base64 EncodedPhoto list
  signal: AbortSignal.timeout(timeoutMs),    // AI_ENGINE_TIMEOUT_MS, default 100_000
})
```
The timeout sits above ai-engine's own 90 s budget so ai-engine answers first. No retry: a repeat would bill the plant APIs and the diagnosis model twice. Error mapping, all as `DomainError`:
- `TimeoutError` → 504 `diagnosis_timeout`; other fetch failure → 503 `diagnosis_unavailable`
- non-2xx with `{ code, message }` and status 422/502/503/504 → passed through; anything else → 502 `diagnosis_failed`
- 2xx that fails `DiagnoseResponse.safeParse` → 502 `diagnosis_invalid`

`AI_ENGINE_TOKEN` equals `AIE_SERVICE_TOKEN` in apps/ai-engine. apps/api sends photos only to ai-engine, never to a vendor.

## Don't fetch user-supplied URLs from the API (API7 SSRF)
**Why:** a "photo URL" like `http://169.254.169.254/` reads cloud metadata.
```ts
// ❌ DiagnosisUpload = z.object({ photoUrl: z.url() })
// ✅ photos arrive only as multipart file uploads: z.instanceof(File)
```

## Sources
- https://owasp.org/API-Security/editions/2023/pt-pt/0x04-release-notes/
- https://nordicapis.com/a-look-at-the-owasp-api-security-top-10-2023/
- https://owasp.org/Top10/2025/
- https://jsr.io/@hono/otel
- https://hono.dev/docs/middleware/builtin/cors
- https://hono.dev/docs/middleware/builtin/body-limit
