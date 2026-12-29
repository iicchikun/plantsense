---
name: api-hono
description: >-
  How to build apps/api and its shared packages: Hono + @hono/zod-openapi with Zod 4, OpenAPI 3.1 and the generated TypeScript client, the shared diagnosis-contract, multipart photo uploads, RFC 9457 problem+json errors, per-IP rate limits, the ai-engine client, and API security and observability, all with the backend ATOM layering. Use when adding or changing an API route, middleware, Zod schema, upload limit, OpenAPI spec or generated client; touching POST /v1/diagnoses, photo validation, body limits or rate limits; changing the diagnosis result contract; or calling ai-engine from the API.
paths:
  - "apps/api/**"
  - "packages/validators/**"
  - "packages/api-client/**"
  - "packages/diagnosis-contract/**"
---

# api-hono

`apps/api` is a Node service (port 8890) built on Hono 4 with `@hono/zod-openapi`. It is PlantSense's public edge: `GET /health` and `POST /v1/diagnoses`, which takes 1-3 plant photos as multipart, validates them, rate limits per IP and forwards them to ai-engine as JSON (`DiagnoseRequest`, base64 photos) with a service token. It makes no LLM or plant API calls. Its OpenAPI 3.1 spec is the contract for `packages/api-client` (TypeScript, for web); the diagnosis result shape comes from `packages/diagnosis-contract`, shared with ai-engine. Pinned as of 2026-10-15: hono ~4.13 (5.0 is RC only), @hono/zod-openapi ~1.6, zod ^4.6.7. Read the reference file for the area you touch before writing code.

v1 has no accounts. `packages/db` (Drizzle, Postgres 18; Neon online) holds one table, `daily_checks`, and only apps/api uses it. Auth (Better Auth) and the full database rules return with accounts and scan history in phase 3.

## Topics

### [Hono app](reference/hono-app.md)
- Use OpenAPIHono everywhere, not plain Hono
- Mount one route module per feature with app.route()
- Type the context once with an AppEnv
- Register middleware in a fixed order
- Keep handlers thin: parse, call one use case, map the result
- Throw HTTPException or domain errors, map them in one onError
- Return 422 from one shared validation hook
- Set body limits per route and check photo bytes
- Pick OpenAPI clients over Hono RPC for this monorepo
- Test routes with app.request and a faked ai-engine client

### [Contract and clients](reference/openapi-clients.md)
- Install exactly one copy of zod in the workspace
- Write Zod 4 syntax, not Zod 3
- Keep packages/validators framework-free
- Define every route with createRoute and full responses
- Emit OpenAPI 3.1 from code and commit the file
- Serve docs with Scalar outside production only
- Generate the TypeScript client into packages/api-client
- Share the diagnosis result through packages/diagnosis-contract
- Version the API in the path and only add inside a version

### [Security and operations](reference/security-ops.md)
- Whitelist accepted fields and returned fields (API3)
- Rate limit by IP, stricter on costly flows (API4, API6)
- Allow only known CORS origins
- Validate env once at boot and fail fast
- Log structured JSON with a request id, and redact secrets
- Add OpenTelemetry and Sentry later (phase 2)
- Call ai-engine with a service token and a timeout, never retry
- Don't fetch user-supplied URLs from the API (API7 SSRF)

### [ATOM architecture](reference/atom-architecture.md)
- Layer every feature the same way
- Import only downward
- One function per use case
- Change the contract before its consumers
- Keep each commit green and single-purpose

## Never do
1. Never call a plant API (Plant.id, PlantNet) or an LLM (Gemini, an OpenAI-compatible host, Claude) from apps/api; ask ai-engine over HTTP with a service token and a timeout.
2. Never send photos or PII anywhere but ai-engine; only ai-engine talks to Plant.id, PlantNet and the configured model provider (Google for Gemini by default, the OpenAI-compatible host such as Groq or Ollama, or Anthropic).
3. Never trust a photo's Content-Type or file name; check magic bytes (`sniffPhotoType`), count (`MAX_PHOTOS`) and size (`MAX_PHOTO_BYTES`).
4. Never log photo bytes or base64; log photo count and byte size at most.
5. Never add a route to a plain `Hono` instance or hand-edit `openapi.json` or the generated client.
6. Never make a breaking change inside `/v1`; add, deprecate, and remove only in a new version.
7. Never read `process.env` outside `src/env.ts`, or log tokens or cookies.
8. Never return an error that is not RFC 9457 problem+json from the one `onError`.

## ATOM in this app
Layering (small units composed upward): `features/<domain>/` with `domain.ts` (pure: `MAX_PHOTO_BYTES`, `sniffPhotoType`) and `rate-limit.ts` (`createWindowLimiter`) → `service.ts` (one function per use case: `createDiagnosis(aiEngine, files)`) → `routes.ts` (inline upload schema, createRoute, body limit, rate limit, thin handler) → `app.ts` (`createApp({ env, aiEngine })` composition) → `server.ts` (real client, `serve`). Feature folders under `apps/api/src/features/`: `diagnoses/`, `health/`; the only outbound client is `apps/api/src/clients/ai-engine.ts`, injected through `createApp`; cross-cutting HTTP code (router factory, problem+json, responses, logger, client IP, `AppEnv`) in `apps/api/src/http/`. `Problem` and `HealthResponse` live in `packages/validators`; `DiagnoseRequest`, `DiagnoseResponse` and `MAX_PHOTOS` in `packages/diagnosis-contract`.

Example for "users get a diagnosis from plant photos", split into PRs that each pass CI:
```text
PR1 feat(validators): add Problem and HealthResponse
PR2 feat(diagnosis-contract): add DiagnoseRequest and DiagnoseResponse   # Pydantic models regenerated
PR3 feat(diagnoses): add sniffPhotoType with magic-byte tests
PR4 feat(diagnoses): add ai-engine client with token and timeout, no retry
PR5 feat(diagnoses): POST /v1/diagnoses with body limit and per-IP rate limit
PR6 chore(api-client): regenerate from openapi.json
```
Commit style: `fix(diagnoses): return 415 when magic bytes are not JPEG or PNG`, `refactor(diagnoses): move photo checks into service.ts`, `chore(api-client): regenerate from openapi.json`.
