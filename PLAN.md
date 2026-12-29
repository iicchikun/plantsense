# PlantSense: build plan

What ships in v1 (and what is cut) is in `V1_SCOPE.md`.

A phone-first web app: take or pick one to three photos of a plant, get back what it is, whether it looks healthy (with the likely issues and the evidence for each), practical next steps, and how to care for it. Specialist plant models name the species, suggest diseases and supply care facts; a vision LLM (Gemini by default, Groq as fallback) checks those against the photos and writes the profile, diagnosis and care guide.

## Architecture

```
apps/web (Next.js) ── REST/OpenAPI ──► apps/api (Hono) ── HTTP + service token ──► apps/ai-engine (Python)
   camera, resize,     api-client        validate, rate limit,                       FastAPI diagnose job
   result screen                         problem+json                                 ├── Plant.id v3 (species + health)
                                                                                      ├── Pl@ntNet v2 (species)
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
| AI engine | Python, FastAPI, httpx; LLM via openai SDK (Groq main; Ollama, OpenRouter), google-genai (Gemini fallback) or Anthropic SDK (Claude) |
| Plant models | Plant.id v3 (Kindwise) identification with `health: "all"`, Pl@ntNet v2 identify |
| Hosting | Vercel, one project per app in `sin1`; Neon Postgres for the shared daily count ([docs/deploy.md](docs/deploy.md)) |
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
3. ai-engine runs Plant.id and PlantNet concurrently, each with its own timeout, and records each as `ok`, `skipped` or `failed`.
4. ai-engine sends the photos plus the specialist results to the configured LLM with a versioned system prompt and gets a schema-valid `Diagnosis` back (structured output for Gemini and Claude, JSON mode plus validation for OpenAI-compatible hosts). Refusal and truncation map to typed errors.
5. api returns `{ diagnosis, sources }`; web shows the plant profile, the health verdict, issues with evidence and specialist agreement, next steps, the care guide (light, water, soil, climate, toxicity), retake advice and what each specialist saw.

## ATOM approach

Applied in every app; full method in `.claude/skills/atom-approach`.
1. **Atomic Design** for UI: tokens → atoms → molecules → organisms → templates → pages. On the backend the same idea follows each stack's own idioms: small single-purpose units composed upward (contracts and pure functions → clients → jobs/services → thin routes).
2. **Atomic changes:** one logical change per commit, Conventional Commits, every commit green, small PRs, contracts shipped before the code that depends on them.

## Phases

| Phase | Ships | Status |
|---|---|---|
| 0. Foundation | Repo scaffold, shared config, skills, CI | ✅ merged (#1) |
| 1. Diagnose v1 | Contract, ai-engine diagnose job, api edge, web camera + result screen, plant profile + care guide, pluggable LLMs | ✅ merged (#1, #4) |
| 2. Production roadmap | The eight pillars below, in order | ⏳ in progress |
| 3. Accounts + history | Better Auth, scan history with opt-in photo storage and deletion | after pillar 6 |

## Roadmap

Built in this order; each pillar is one PR or a short stack, and later pillars are measured with the first.

| # | Pillar | Deliverables | Depends on |
|---|---|---|---|
| 1 | **Evaluation** (harness ✅, CI gate next) | Labelled set of openly licensed plant photos (species, health, issues, toxicity) kept outside git with a committed manifest; an eval runner that replays recorded specialist answers so runs are cheap and repeatable; scores for species accuracy, health verdict, issue recall, pet-toxicity safety (never "non_toxic" for a toxic plant), schema validity, latency and cost; per-provider and per-prompt-version comparison; offline recorded cases gate prompt changes in CI | – |
| 2 | **Observability** | JSON logs in every service; one request id from web through api to ai-engine; per-step latency, specialist ok/skipped/failed rates, fallback rate and vendor quota use; Sentry; Langfuse traces with prompt version and provider | 1 |
| 3 | **Reliability** | Backoff retries for idempotent specialist lookups (never for the whole diagnosis); a circuit breaker per vendor; daily quota counters that skip Pl@ntNet before the vendor refuses; LLM fallback on by default; readiness check that reports vendor reachability | 2 |
| 4 | **Caching** | Specialist results by photo hash (short TTL, free retries); Claude prompt caching for the fixed system prompt; in-memory first, Redis once there is more than one instance | 2, 3 |
| 5 | **Security** | Server-side re-encode with a pixel cap (strips EXIF even from non-browser callers); production CORS and secrets; CodeQL and dependency scanning; prompt-injection cases (text inside photos) in the eval set; credit Pl@ntNet in the app (appreciated, not required) | 1 |
| 6 | **Data ingestion** | Own plant knowledge base: scheduled, quota-aware sync of openly licensed species, care and toxicity data into Postgres (Drizzle, owned by apps/api) with source and licence per fact | 3, 4 |
| 7 | **Retrieval** | pgvector embeddings over the knowledge base; ai-engine retrieves facts for the identified species and visible symptoms through apps/api; the LLM answers from cited facts and the UI shows where advice came from | 6 |
| 8 | **Scalability** | Shared Redis for rate limits and cache; diagnoses as background jobs with progress if they get slower; several ai-engine instances; k6 load tests against faked vendors | 4 |

## Decisions

- **Direction (2026-12-29):** a portfolio project first, meant to become a business later, for Europe and Asia. Before going public: paid Gemini or another fallback (its free tier may not serve the EEA, UK or Switzerland) and a production Groq model or another provider (`qwen/qwen3.8-27b` is a preview).
- **Pl@ntNet diseases (2026-12-29):** its disease lookup is an extra hint for the LLM, never a verdict. Guesses under 0.08 are dropped: wrong guesses on disease-free test photos reached 0.07, while the correct zucchini mildew scored only 0.098 to 0.109 depending on how the photo was saved. The aloe's wrong "cottony rot" (0.13 to 0.15) still gets through, so the LLM must check every hint. Each check uses 2 of the 500 free daily requests, so about 250 checks a day. The free plan allows commercial use.
- **Prompt v4 is the default (eval, 2026-11-02, Groq `qwen/qwen3.8-27b`, 2 completed runs per prompt):** pet-toxicity safety 6/8 → 8/8, care guide 14/16 → 15/15, health 11/16 → 14/15, retake advice 1/2 → 2/2, fully passed 10/18 → 12/17; expected issue 7/8 → 6/8 and species 12/14 → 10/13 slipped by one or two cases. The Monstera close-up is still misidentified on every run. Gemini `gemini-flash-latest` completed only 3/9 cases on v3.
- **Eval CI gate runs on Groq:** Gemini's free tier allows about 20 requests a day per model and fails under load, so it cannot finish the set. The gate uses a Groq key stored as a GitHub secret.

- **Prompt v8 and photo quality (2026-12-29):** the model rates the photos first and code turns any verdict on a poor photo into "not sure". `gemini-3.5-flash-lite` fully passed 8/9 in both runs (v7: 7/9 twice), with the blurred photo right both times; the Monstera close-up still fails. `gemini-3.1-flash-lite` passed 5/9 and still calls the healthy Dieffenbachia unhealthy, so it is only the backup.
- **Hosting (2026-12-29):** three Vercel projects as in Bali Stays, the Python service included (its uv workspace builds there). Neon starts with one table, `daily_checks`, so all visitors share one daily limit; accounts will use the same database.
- **Free Gemini tier online (2026-12-29):** no billing for now, so the api refuses checks from the EU, EEA, UK and Switzerland (`COUNTRY_HEADER`), as Google's terms require. The example works everywhere. Opening Europe needs a paid project; steps in `docs/deploy.md`.
- **Privacy (2026-12-29):** `/privacy` names who receives photos (Google, Pl@ntNet, Vercel) and says Google may use them on the free tier. The site is for adults, because Google's terms rule out apps aimed at under-18s.
- **Model chain (2026-12-29):** a briefly busy Gemini is retried once, then `gemini-3.1-flash-lite`, then Groq; a model over its limit is skipped until it is due back.
- **Try an example (2026-12-29):** the home page shows one saved real answer (`apps/web/src/features/diagnosis/data/example-diagnosis.json`, photo CC0), so visitors see a full result without using any AI quota. Replace it only with another real answer.
- **Model (2026-12-29):** Gemini `gemini-3.5-flash-lite` as the main model, Groq `qwen/qwen3.8-27b` as the fallback. On prompt v7 Gemini fully passed 7/9 in both runs (issues 4/4, pet safety 4/4, 3 to 7 s a photo) and `gemini-3.1-flash-lite` 5/9; the larger Flash models only returned 503s or timed out. Groq ran out of its daily free tokens before v7 could be tested on it; its best was 6/9. v7 was written against some of these same photos, so the 50-photo test is the fairer check. This replaces the earlier choice of Groq first (2026-11-02: Groq fully passed 6/9 and named 4/4 expected issues; Lite 3/9 and 1/4 but 4/4 on pet-toxicity safety). Gemini's free tier may use inputs and our Groq model is a preview, so before real users move to a paid tier, Claude (`claude-sonnet-5-5`) or local Ollama, again chosen by eval results.
- **Perenual removed (2026-12-29):** its terms bar commercial use and showing its content publicly, and it reported aloe as safe for pets. Don't add it back without a commercial licence.
- **No storage in v1:** photos live only for the request. History needs consent, retention and deletion first (phase 3).
- **Specialists are optional:** the app works with only one LLM key; leave `AIE_LLM_FALLBACK` empty and set `AIE_LLM_PROVIDER` to match.
