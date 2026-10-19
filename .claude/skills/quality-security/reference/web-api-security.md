# Web and API security

Baselines: OWASP Top 10:2025 (web) and OWASP API Security Top 10:2023. Next.js 16.4, Hono 4.13.x, FastAPI 0.143. v1 has no accounts, no cookies and no database; object-level authorization (BOLA), CSRF and auth rules come back with Better Auth (phase 3).

## Map every OWASP item to a concrete control here

**Why:** A list nobody maps to code is a poster, not a control.

| OWASP | Where it bites this app | Control (rule below) |
|---|---|---|
| A01 Broken Access Control (includes SSRF) / API5 BFLA | ai-engine reachable without the api, `/docs` in prod | service token; ai-engine not public; `/docs` and `/openapi.json` off when production |
| A02 Security Misconfiguration / API8 | CORS, headers, debug routes | CORS to `WEB_ORIGINS`; headers in `next.config.ts` and `secureHeaders()` |
| A03 Software Supply Chain Failures | npm/PyPI deps, GitHub Actions | lockfiles, `minimumReleaseAge`, SHA-pinned actions, gitleaks, Dependabot cooldown |
| A04 Cryptographic Failures | vendor keys, service token | TLS only; `SecretStr`; constant-time `token_matches` |
| A05 Injection | multipart fields, vendor text into prompts | zod/pydantic on every input; `wrap_untrusted` (see LLM file) |
| A06 Insecure Design / API6 Sensitive Business Flows | `POST /v1/diagnoses` costs money per call | 20 per hour per IP, photo limits, timeouts, no retries |
| A07 Authentication Failures / API2 | api → ai-engine hop | bearer service token, never in the browser |
| A08 Software or Data Integrity Failures | uploaded images | magic bytes (`sniffPhotoType`), 4 MB per photo |
| A09 Security Logging and Alerting Failures | token rejections, rate-limit hits | request logs with status; alerts later |
| A10 Mishandling of Exceptional Conditions | vendor or model down, model refusal, bad image | typed `DomainError`/`DiagnosisError` → problem+json or `ErrorResponse` |
| API3 BOPLA | raw vendor payloads, cost/token fields | `DiagnoseResponse` strict schemas both ways |
| API4 Unrestricted Resource Consumption | photo size/count, LLM tokens | `MAX_PHOTOS`, `MAX_PHOTO_BYTES`, body limits, `MAX_TOKENS`, `DIAGNOSE_BUDGET_S` |
| API7 SSRF | a future "diagnose from URL" | allowlist + private IP block; v1 accepts uploads only |
| API9 Improper Inventory | old routes, preview deploys | committed `packages/api-client/openapi.json` is the inventory |
| API10 Unsafe Consumption of APIs | Plant.id, PlantNet, Perenual, LLM (Gemini, OpenAI-compatible, Claude), ai-engine responses | pydantic on vendor payloads and strict `Diagnosis` validation of model JSON; `DiagnoseResponse.safeParse` in the api |

## Whitelist fields in and out (BOPLA)

**Why:** Over-sharing and over-accepting are the same bug from two sides.

```ts
// ❌ return c.json(await res.json())   // whatever ai-engine sends goes to the browser
// ✅ apps/api/src/clients/ai-engine.ts
const parsed = DiagnoseResponse.safeParse(await res.json());
if (!parsed.success) {
  throw new DomainError(502, "diagnosis_invalid", "The diagnosis came back malformed");
}
return parsed.data;
```

Every contract schema is `z.strictObject` (Pydantic `extra='forbid'`), so invented fields fail. The upload schema reads only `images`. Responses never include raw vendor payloads beyond the trimmed `sources`, token counts, cost, model ids or prompts. Non-pass-through ai-engine errors become 502 `diagnosis_failed` without echoing the body.

## Send security headers from `next.config.ts` and the api

**Why:** The page shows model-written text and opens the camera; clickjacking and injected scripts are real risks.

```ts
// apps/web/next.config.ts
const contentSecurityPolicy = [
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");
// plus Permissions-Policy camera=(self), microphone=(); nosniff; Referrer-Policy; X-Frame-Options DENY
```

The api adds `secureHeaders()` from `hono/secure-headers` to every response. Later: tighten the CSP with `connect-src 'self'` plus the `NEXT_PUBLIC_API_URL` origin and `img-src 'self' blob:`; a script nonce needs `proxy.ts` and forces dynamic rendering, so decide that deliberately. Start new directives as `Content-Security-Policy-Report-Only`. Never allow a plant API or LLM host (Gemini, the OpenAI-compatible host, Anthropic).

## Lock CORS to the web origin

**Why:** A wildcard lets any site spend our vendor budget from its visitors' browsers.

```ts
// ❌ app.use("*", cors())   // defaults to origin "*"
// ✅ apps/api/src/app.ts
app.use("*", cors({ origin: env.WEB_ORIGINS }));
```

`WEB_ORIGINS` is a comma-separated list parsed in `apps/api/src/env.ts` (dev `http://localhost:3400`). No `localhost` origins in production; no `credentials: true` while v1 has no cookies. CORS is not access control: the rate limit and photo limits still apply to non-browser callers. When cookie auth arrives, add `hono/csrf` and Better Auth `trustedOrigins`.

## Never fetch user-supplied URLs from the server without a guard (SSRF)

**Why:** "Diagnose a photo from a link" could read cloud metadata (169.254.169.254) or reach ai-engine.

```ts
// ❌ const img = await fetch(body.url)
// ✅ later, if a URL feature is planned: https only, resolve DNS, block private and reserved
//    addresses, redirect: "manual" and re-check each hop, AbortSignal.timeout
```

v1 accepts uploaded files only; the only server-side fetches go to fixed hosts (`AI_ENGINE_URL`, `PLANT_ID_URL`, `PLANTNET_URL`, `PERENUAL_URL`, and the configured LLM host: Google Gemini, `AIE_OPENAI_COMPAT_BASE_URL` or Anthropic). The base URL is an operator setting, never taken from a request.

## Validate uploads by content; EXIF is dropped in the browser

**Why:** Extensions and `Content-Type` lie; phone photos carry EXIF GPS of the user's home.

```ts
// ❌ trust file.type === "image/jpeg"
// ✅ apps/api/src/features/diagnoses/service.ts
if (file.size > MAX_PHOTO_BYTES) {
  throw new DomainError(413, "photo_too_large", "Each photo must be 4 MB or smaller");
}
const bytes = new Uint8Array(await file.arrayBuffer());
const mediaType = sniffPhotoType(bytes.subarray(0, 8));
if (!mediaType) throw new DomainError(415, "unsupported_photo", "Photos must be JPEG or PNG");
```

Limits: `MAX_PHOTOS = 3` in `@repo/diagnosis-contract` (zod `.min(1).max(MAX_PHOTOS)` → 422 `validation_failed`), `MAX_PHOTO_BYTES = 4 MB` in `apps/api/src/features/diagnoses/domain.ts`, a route `bodyLimit` of `MAX_PHOTOS * MAX_PHOTO_BYTES + 64 KB` (413 `upload_too_large`) and 100 KB for every other route. The api does not decode, re-encode or strip images: EXIF/GPS is dropped by the canvas re-encode in `apps/web/src/features/diagnosis/lib/resize-photo.ts`, so a non-browser caller can still send EXIF. The ai-engine trusts the api's checks and only base64-decodes. Photos are never written to disk or a bucket in v1.

## Rate-limit per IP on the diagnosis flow

**Why:** API4/API6: every diagnosis spends Plant.id, PlantNet, Perenual (2 of 100 free requests a day) and model money or quota; scripts will find the endpoint.

```ts
// apps/api/src/features/diagnoses/routes.ts: fixed window in memory
const limit = createWindowLimiter({ max: 20, windowMs: 60 * 60_000 });
const verdict = limit(clientIp(c, trustedIpHeader));
if (!verdict.ok) {
  c.header("retry-after", String(verdict.retryAfterS));
  throw new DomainError(429, "rate_limited", "Too many checks, try again later");
}
```

`clientIp` trusts `TRUSTED_IP_HEADER` (e.g. `fly-client-ip`) only when set, else the socket address; never a client-controlled `X-Forwarded-For`. The window is per instance; move to a shared store before scaling out.

## Authenticate api to ai-engine with a service token

**Why:** ai-engine holds every vendor key; anyone who can reach it can spend them.

```python
# ❌ if request.headers.get("authorization") == f"Bearer {settings.service_token}":
# ✅ apps/ai-engine/src/ai_engine/entrypoints/http/auth.py
def require_service_token(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    expected = settings.service_token.get_secret_value()
    if creds is None or not token_matches(creds.credentials, expected):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid service token")
```

The api sends `AI_ENGINE_TOKEN` (min 16 chars; generate with `openssl rand -base64 32`), the same value as `AIE_SERVICE_TOKEN`. It lives only in api and ai-engine secrets, never in the browser. `/health` is the only unauthenticated route; ai-engine should have no public ingress. The api call has `AbortSignal.timeout(AI_ENGINE_TIMEOUT_MS)` (100 s, longer than the ai-engine's 90 s budget).

## Keep secrets out of code, bundles and logs

**Why:** One leaked vendor key or service token is a bill and a privacy incident.

```ts
// ❌ NEXT_PUBLIC_PLANT_ID_API_KEY, or process.env read deep inside a module
// ✅ apps/api/src/env.ts: the only place that reads process.env; fails fast at boot
AI_ENGINE_URL: z.url(),
AI_ENGINE_TOKEN: z.string().min(16),
```

```python
# apps/ai-engine/src/ai_engine/settings.py: vendor keys exist only here, as SecretStr
service_token: SecretStr
gemini_api_key: SecretStr | None = None  # required when gemini is the provider or fallback
openai_compat_api_key: SecretStr | None = None
anthropic_api_key: SecretStr | None = None
plant_id_api_key: SecretStr | None = None  # unset = specialist skipped
plantnet_api_key: SecretStr | None = None
perenual_api_key: SecretStr | None = None  # unset = care lookup skipped
```

pino redacts `authorization`, `cookie` and `*.token`; PlantNet and Perenual errors carry the status only, never the URL with the key (both send it in the query string). gitleaks scans the full history on every PR. `.env.example` holds names and comments only; `.env` is gitignored.

## Treat the supply chain as attack surface

**Why:** A03:2025 is new because of tag hijacks on popular actions and npm worms.

```yaml
# ❌ uses: actions/checkout@v7   (tags can be moved)
# ✅ .github/workflows/ci.yml
- uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
```

In place: `pnpm-lock.yaml` and `uv.lock` committed; `pnpm install --frozen-lockfile` and `uv sync --locked`; `minimumReleaseAge: 1440` and `strictPeerDependencies` in `pnpm-workspace.yaml`; `allowBuilds` for install scripts; Dependabot weekly with grouped minor/patch and a 3-day cooldown; `permissions: contents: read`; `persist-credentials: false`; gitleaks pinned by version and sha256. Later: `pnpm audit --prod` / `pip-audit` and image scanning once there are Docker images. Never use `pull_request_target` with a checkout of PR code.

## Sources
- https://top10.owasp.org/2025
- https://apisecurity.io/owasp-api-security-top-10/
- https://nextjs.org/docs/app/guides/content-security-policy
- https://hono.dev/docs/middleware/builtin/cors
- https://hono.dev/docs/middleware/builtin/body-limit
- https://hono.dev/docs/middleware/builtin/secure-headers
