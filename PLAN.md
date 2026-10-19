# PlantSense: build plan

What ships in v1 (and what is cut) is in `V1_SCOPE.md`.

A phone-first web app: take or pick one to three photos of a plant, get back what it is, whether it looks healthy (with the likely issues and the evidence for each), practical next steps, and how to care for it. Specialist plant models name the species, suggest diseases and supply care facts; a vision LLM (Gemini by default) checks those against the photos and writes the profile, diagnosis and care guide.

## Architecture

```
apps/web (Next.js) ── REST/OpenAPI ──► apps/api (Hono) ── HTTP + service token ──► apps/ai-engine (Python)
   camera, resize,     api-client        validate, rate limit,                       FastAPI diagnose job
   result screen                         problem+json                                 ├── Plant.id v3 (species + health)
                                                                                      ├── Pl@ntNet v2 (species)
                                                                                      ├── Perenual (care facts by species name)
                                                                                      └── LLM: Gemini | Groq/Ollama | Claude
```

- **apps/web** is UI only. It resizes photos in the browser (≤1280 px JPEG) and posts them from the browser straight to apps/api through `@repo/api-client`.
- **apps/api** is the public edge: upload validation, per-IP rate limits, error shape, the committed OpenAPI spec. It makes no LLM or vendor calls; it asks ai-engine.
- **apps/ai-engine** owns every model and vendor call, every prompt and every eval. Plant.id and PlantNet run in parallel; either may be skipped (no key) or fail without failing the diagnosis. The configured LLM then reconciles them with the photos and returns a typed `Diagnosis`; a fallback LLM answers when the main one is rate limited or down.
- **packages/diagnosis-contract** defines the diagnosis result once in Zod. TS imports it directly; JSON Schema and Pydantic models are generated from it, and CI fails if they drift.

## Stack

| Layer | Choice |
|---|---|
| Monorepo | pnpm workspaces + Turborepo; uv workspace for Python |
| Web | Next.js App Router, React, TypeScript, Tailwind, shadcn/ui on Base UI, TanStack Query |
| API | Hono + @hono/zod-openapi, Zod, pino |
| AI engine | Python, FastAPI, httpx; LLM via google-genai (Gemini, default), openai SDK (Groq, Ollama, OpenRouter) or Anthropic SDK (Claude) |
| Plant models | Plant.id v3 (Kindwise) identification with `health: "all"`, Pl@ntNet v2 identify |
| Hosting | Vercel (web), Fly/Railway/Cloud Run (api, ai-engine) |
| Observability | Sentry, OpenTelemetry, Langfuse (later) |

## Repo layout

```
apps/
  web/          Next.js
  api/          Hono REST + OpenAPI
  ai-engine/    Python: FastAPI diagnose job
packages/
  ui/                  Atomic Design components (tokens, atoms, molecules, organisms)
  validators/          Zod schemas shared by web and api (Problem, Health)
  diagnosis-contract/  diagnosis result schema → TS + Pydantic
  api-client/          TS client generated from the api's OpenAPI spec
  config/              tsconfig, ESLint, Prettier presets
.claude/skills/        best practices per stack (see CLAUDE.md)
```

## Diagnose flow

1. web: user adds 1–3 photos (camera or gallery); each is resized to ≤1280 px JPEG in the browser.
2. web → api `POST /v1/diagnoses` (multipart `images`). api checks count, type (JPEG/PNG by magic bytes) and size, applies a per-IP limit, and forwards to ai-engine.
3. ai-engine runs Plant.id and PlantNet concurrently, each with its own timeout, and records each as `ok`, `skipped` or `failed`. It then looks up the most confident species name in Perenual for care facts (free plan: species IDs 1–3000 only).
4. ai-engine sends the photos plus the specialist results to the configured LLM with a versioned system prompt and gets a schema-valid `Diagnosis` back (structured output for Gemini and Claude, JSON mode plus validation for OpenAI-compatible hosts). Refusal and truncation map to typed errors.
5. api returns `{ diagnosis, sources }`; web shows the plant profile, the health verdict, issues with evidence and specialist agreement, next steps, the care guide (light, water, soil, climate, toxicity), retake advice and what each specialist saw.

## ATOM approach

Applied in every app; full method in `.claude/skills/atom-approach`.
1. **Atomic Design** for UI: tokens → atoms → molecules → organisms → templates → pages. On the backend the same idea follows each stack's own idioms: small single-purpose units composed upward (contracts and pure functions → clients → jobs/services → thin routes).
2. **Atomic changes:** one logical change per commit, Conventional Commits, every commit green, small PRs, contracts shipped before the code that depends on them.

## Phases

| Phase | Ships | Size |
|---|---|---|
| 0. Foundation | Repo scaffold, shared config, skills, CI | 1–2 days |
| 1. Diagnose v1 | Contract, ai-engine diagnose job, api edge, web camera + result screen, plant profile + care guide | 1 week |
| 2. Hardening | Eval set of real plant photos, prompt tuning, latency and cost tracking, PWA install, Sentry | 3–5 days |
| 3. Accounts + history | Better Auth, Postgres + Drizzle, saved scans with opt-in photo storage and deletion | 1–2 weeks |

## Decisions

- **Model:** Gemini Flash on the free tier for now (Groq as fallback), because API credit is not budgeted yet. Free tiers may train on inputs, so before real users move to a paid tier, Claude (`claude-sonnet-5-5`) or local Ollama, chosen by eval results, not by feel.
- **No storage in v1:** photos live only for the request. History needs consent, retention and deletion first (phase 3).
- **Specialists are optional:** the app works with only the LLM key (a free Gemini key), so local dev needs one key.
