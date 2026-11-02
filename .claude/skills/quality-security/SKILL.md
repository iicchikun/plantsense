---
name: quality-security
description: >-
  Testing, security/privacy and observability rules for every app in this monorepo (web, api, ai-engine, packages): the test pyramid mapped to ATOM layers, Vitest 5 / RTL / user-event / contract tests / pytest with httpx transports, the photo eval harness (golden cases, recorded specialists, deterministic scores), plus phase 2 Playwright E2E; OWASP Top 10:2025, API Top 10:2023 and LLM Top 10:2025 mapped to this app; photo privacy (EXIF/GPS, vendors, logs); JSON logs and per-call LLM cost now, Sentry, OpenTelemetry and Langfuse in phase 2.
  Use when writing or fixing any test or CI workflow; adding a route, upload rule, vendor client, prompt or eval case; touching CORS, CSP/headers, the service token, secrets, rate limits or dependencies; adding a vendor or anything that logs, traces or stores photos or user data; or adding metrics or alerts.
paths:
  - "**/*.test.*"
  - "**/tests/**"
  - "**/vitest.config.*"
  - "apps/api/src/http/**"
  - "apps/api/src/clients/**"
  - "apps/ai-engine/src/ai_engine/entrypoints/http/auth.py"
  - "apps/ai-engine/src/ai_engine/core/untrusted.py"
  - "apps/ai-engine/evals/**"
  - "apps/web/next.config.ts"
  - ".github/workflows/**"
---

# quality-security

This skill keeps PlantSense correct, safe and observable. It says which test to write for each atomic layer, which OWASP risks apply to which code, how uploaded plant photos are checked and kept out of logs, and how vendor-written text is kept from steering the diagnosis model (Gemini by default, or an OpenAI-compatible model or Claude). Versions in use: Vitest 5.0, @testing-library/react 16.3, user-event 14.6, pytest 9.1, pytest-asyncio 1.4, httpx 0.28, Next.js 16.4, Hono 4.13, pino 10, structlog 26. `V1_SCOPE.md` decides what is in v1: Sentry, Langfuse and Playwright E2E are phase 2; the eval harness exists in `apps/ai-engine/evals/`, and its CI gate and LLM judge come next; accounts, storage and a database are phase 3. Rules marked "phase 2" describe code that does not exist yet. Open the reference file for the topic before writing code.

## Topics

### [Test strategy](reference/test-strategy.md)
- Follow the pyramid for this repo
- Mirror the atomic layers in tests
- Ship every change with its tests in the same commit
- Build test data with factories, not shared fixtures
- Quarantine flaky tests within one day
- Keep CI gates in this order

### [JS/TS unit and integration](reference/js-unit-integration.md)
- Keep one Vitest config per package, run through Turbo
- Test atoms and molecules with RTL by role
- Test organisms with user-event; stub `fetch`, not hooks
- Test Hono routes with `app.request`
- Test the ai-engine client by stubbing `fetch`, including timeouts and errors
- Fail the build on contract drift

### [E2E with Playwright (phase 2)](reference/e2e-playwright.md)
- Keep E2E to critical journeys
- Fake ai-engine for E2E, never call real vendors
- Share setup through fixtures, not `beforeEach` chains
- Assert upload limits in the browser before anything is sent
- Run axe on every page E2E visits
- Use `toHaveScreenshot` only for full templates, sparingly

### [ai-engine tests and diagnosis evals](reference/python-and-diagnosis-evals.md)
- Configure pytest-asyncio explicitly
- Unit-test core helpers as plain functions
- Test FastAPI routes with the ASGI transport
- Test vendor clients with a mock transport and the job with fakes
- Keep a golden set of photo cases
- Add a case as YAML plus a registered photo
- Score with deterministic checks, each pass, fail or n/a
- Run evals on every prompt, model or contract change
- Compare models and prompt versions on the same recordings
- Judge with a written rubric, not "is this good?" (next)
- Gate CI on the eval set (next)

### [Web and API security](reference/web-api-security.md)
- Map every OWASP item to a concrete control here
- Whitelist fields in and out (BOPLA)
- Send security headers from `next.config.ts` and the api
- Lock CORS to the web origin
- Never fetch user-supplied URLs from the server without a guard (SSRF)
- Validate uploads by content; EXIF is dropped in the browser
- Rate-limit per IP on the diagnosis flow
- Authenticate api to ai-engine with a service token
- Keep secrets out of code, bundles and logs
- Treat the supply chain as attack surface

### [LLM security and privacy](reference/llm-security-privacy.md)
- Map the LLM Top 10 to the diagnosis
- Fence specialist results as data
- Give the model no tools, only schema-checked JSON output
- Validate every structured output and every rendered output
- Send photos only to Plant.id, PlantNet and the configured LLM provider, without metadata
- Keep photo bytes and PII out of logs, traces and errors
- Keep photos in memory only, and set retention for the rest

### [Observability](reference/observability.md)
- Log JSON with a request id
- Log token usage for every LLM call, and cost for Claude
- Set Sentry v11 `dataCollection` explicitly (phase 2)
- Upload source maps per release and hide them from the public (phase 2)
- Scrub Python events with the EventScrubber (phase 2)
- Propagate one trace from web to api to ai-engine (phase 2)
- Trace every LLM call in Langfuse without photos (phase 2)
- Measure diagnosis latency and cost per request (phase 2)
- Define SLOs and alert on burn rate (phase 2)

## Never do

1. Never send photos or PII to anyone but Plant.id, PlantNet and the configured LLM provider(s) (Google for Gemini, the OpenAI-compatible host, Anthropic); Perenual gets only a species name. Never serve real users from a Gemini or Groq free tier; never bypass the browser re-encode in `resize-photo.ts`, which is what drops EXIF/GPS (the api and ai-engine do not strip it).
2. Never log, trace or attach photo bytes or base64 anywhere; log photo count and total bytes at most (as the api's `diagnose` log line does).
3. Never put vendor-written text into a prompt without `wrap_untrusted`, and never give the model a tool.
4. Never call a plant API or an LLM from apps/web or apps/api; only ai-engine does, behind the service token.
5. Never trust `Content-Type` or the file name of an upload; check magic bytes (`sniffPhotoType`), size (`MAX_PHOTO_BYTES`) and count (`MAX_PHOTOS`).
6. Never fetch a user-supplied URL from the server without an SSRF guard.
7. Never commit secrets or production keys in tests or evals, and never commit eval photos (`test-data/eval/`; recordings and the `photos.yaml` registry are committed); never expose a secret through `NEXT_PUBLIC_*`; never let tests reach real vendors.
8. Never reference a GitHub Action by tag; pin to a full commit SHA with a version comment.
9. Never fix a flaky test with a sleep, and never leave it un-quarantined past one day.
10. Phase 2: never add Sentry v11 without setting `dataCollection`; its defaults collect HTTP bodies, which here are photos.
11. Never send `temperature`/`top_p`/`top_k`, assistant prefill, `budget_tokens` or forced `tool_choice` to Claude 5.5 models (400), in the Claude provider or in eval judges.

## ATOM in this app

Tests mirror the layers:
- **Atom** `packages/ui/src/atoms/badge.tsx` → `badge.test.tsx` next to it (RTL + user-event, jsdom).
- **Organism** `apps/web/src/features/diagnosis/organisms/diagnosis-result.tsx` → `diagnosis-result.test.tsx` (RTL, rendered from a `DiagnoseResponse`).
- **Page** `apps/web/src/app/page.tsx` → Playwright E2E (phase 2).
- **Domain function** `apps/api/src/features/diagnoses/domain.ts` (`sniffPhotoType`) → pure Vitest unit.
- **Route** `apps/api/src/features/diagnoses/routes.ts` (thin handler over `createDiagnosis` in `service.ts`) → `app.request` with a fake `AiEngine`, covering 200/413/415/422/429 and passed-through ai-engine errors.
- **Core helper** `apps/ai-engine/src/ai_engine/core/untrusted.py` → pytest unit; **diagnose job** → pytest with fake async callables; golden photo evals in `apps/ai-engine/evals/` (`eval` script), scored by `evals/scoring.py` with its own pytest unit tests.

Backend atoms do one thing and keep no hidden state: `sniffPhotoType` is a pure function, `createDiagnosis` and `diagnose()` take their collaborators as arguments, and nothing about a photo outlives the request.

Atomic changes, each green on its own:

```text
feat(ui): add Badge atom with RTL tests
feat(diagnoses): sniff JPEG/PNG magic bytes with route tests
fix(security): compare the ai-engine service token in constant time
feat(diagnosis-contract): add retake_advice with TS and Python tests
test(ai-engine): cover a closing untrusted tag in vendor text
chore(ci): pin setup-uv to commit SHA
```

Security fixes are always their own `fix(security): …` commit with the regression test that failed before the fix; never bundle them into a feature commit. Adding a vendor that receives user data is its own PR that also updates the sub-processor list (create `docs/privacy/sub-processors.md` with the first such PR; it does not exist yet).
