# v1 scope

The smallest app that lets someone photograph a plant on their phone and learn what it is, whether it is healthy, and how to care for it, in plain language. This file overrides the skills on **scope**; the skills still decide **how** to build what is in scope.

## Must have

### Web (apps/web, packages/ui)
- [ ] One screen, phone first: add 1–3 photos from the camera (`capture="environment"`) or the gallery, see thumbnails, remove any
- [ ] Resize each photo in the browser to ≤1280 px JPEG before upload; show an error for unreadable files
- [ ] "Check my plant" submits; analysing state; error state with retry
- [ ] Result: health verdict (healthy / unhealthy / uncertain), plant name + scientific name + confidence, summary, issues with likelihood, evidence and specialist agreement, next steps by urgency, retake advice
- [ ] Plant profile on every result, healthy or not: what the plant is (one or two sentences), a Wikipedia link when Plant.id has one
- [ ] Care guide on every result: light, water, soil, temperature and humidity, a few tips, and toxicity for pets and people (with a caution when unknown)
- [ ] "What the specialists saw": Plant.id and PlantNet top results, or why one was skipped or failed
- [ ] "Not a lab diagnosis" note; "Check another plant" resets
- [ ] Light and dark from tokens, 24×24 px minimum targets, one h1, polite live region for the result
- [ ] Web app manifest and icon so it can be added to the home screen

### API (apps/api, packages/validators, packages/api-client)
- [ ] `GET /health`
- [ ] `POST /v1/diagnoses`: multipart `images` (1–3), JPEG/PNG checked by magic bytes, ≤4 MB each, body limit, per-IP limit (fixed window, in memory)
- [ ] Forwards to ai-engine with a bearer service token and a wall-clock timeout; maps ai-engine errors to problem+json
- [ ] Committed OpenAPI spec and generated TS client; `/docs` outside production only
- [ ] CORS for the web origin, secure headers, request id, JSON logs without photo data

### AI engine (apps/ai-engine, packages/diagnosis-contract)
- [ ] Contract first (own commit): `Diagnosis`, `SpecialistSources`, `DiagnoseResponse` in Zod → JSON Schema → Pydantic
- [ ] `POST /v1/diagnoses` behind the service token; `GET /health`
- [ ] Plant.id v3 client (identification with `health: "all"`, top 3 species and non-redundant diseases) and PlantNet v2 client (top 3 species; 404 = no match), run concurrently, each optional and bounded by a timeout
- [ ] LLM clients behind one seam: Gemini (default, free tier), OpenAI-compatible (Groq, Ollama) and Claude; one client per process, explicit timeouts, schema-valid `Diagnosis`, refusal and truncation mapped to errors
- [ ] `AIE_LLM_PROVIDER` and an optional `AIE_LLM_FALLBACK` used only on rate limits, outages and timeouts
- [ ] Perenual care facts for the most confident species name (search + details, free species range only, paid-only fields treated as unknown), passed to the LLM as evidence
- [ ] Plant.id care details for the top species (watering, light, soil, toxicity, propagation, Wikipedia link) passed to the LLM as evidence
- [ ] The LLM returns the plant profile and care guide with the diagnosis; contract fields are additive (optional) so older clients keep working
- [ ] Versioned system prompt file; specialist results passed as fenced data
- [ ] Token usage and cost logged per call (no photo data, no prompts)
- [ ] Unit tests for clients (mocked transport), the job (fake clients) and the route (ASGI transport)

### Quality, security, deploy
- [ ] CI: format, lint, typecheck, test, build (affected only on PRs), contract drift check, `uv lock --check`, PR title lint; actions pinned by SHA
- [ ] Dependabot for npm, uv and actions with a cooldown
- [ ] `.env.example` per app; env validated at startup

## Cut from v1

Accounts, scan history, photo storage, push reminders, care schedules, multi-language, native app, offline mode, Sentry and Langfuse (phase 2), Playwright E2E (phase 2, with the eval set).

## Product decisions

- Advice favours gentle, widely available treatments and points to a local nursery or extension service for anything serious.
- When the photos can't settle it, the answer is "uncertain" with retake advice, never a confident guess.
- If the photo is not a plant, say so and stop.
