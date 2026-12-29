# PlantSense

Take or pick one to three photos of a plant on your phone and find out what it is, whether it looks sick, what to do about it and how to care for it.

Specialist plant models (Plant.id, Pl@ntNet) name the species and suggest diseases. A vision LLM (Gemini with Groq as fallback, or Ollama or Claude) checks those against the photos and writes plain-language advice.

## What you get

For every photo set, on one phone-friendly screen:

- **What the plant is**: common and scientific name, how sure the match is, a sentence or two about it and a link to its page.
- **Health check**: healthy, needs attention or not sure yet; each likely issue with the evidence in the photos and whether the specialist models agree; next steps ordered by urgency.
- **Care guide**: light, water, soil, temperature and humidity, a few tips, and toxicity for pets and people (cautious: "unknown" rather than a guess).
- **Retake advice** when a better photo would change the answer, and **what each specialist saw** (Plant.id, Pl@ntNet).

It is an AI estimate from photos, not a lab diagnosis.

## How it works

```
apps/web (Next.js) ──► apps/api (Hono) ──► apps/ai-engine (Python, FastAPI)
  camera, resize          checks photos,       ├── Plant.id + Pl@ntNet, in parallel (optional)
                                               └── LLM: Gemini | Groq / Ollama | Claude (+ optional fallback)
```

- The browser resizes each photo to ≤1280 px JPEG (which also drops GPS and other EXIF) and posts it to the api.
- The api checks each file is a real JPEG or PNG of ≤4 MB, allows 20 checks an hour per address and `DAILY_CHECK_LIMIT` a day for everyone, and forwards to the ai-engine.
- The ai-engine asks the photo specialists, then asks the LLM, and returns one validated result. A missing or failing specialist never fails the check.
- The result's shape is defined once in `packages/diagnosis-contract` (Zod), with the Python models generated from it.

More detail: [PLAN.md](PLAN.md) (architecture and phases), [V1_SCOPE.md](V1_SCOPE.md) (what v1 includes), [CLAUDE.md](CLAUDE.md) (how to work in this repo, with best-practice skills per stack in `.claude/skills/`).

## Run it locally

Needs Node 24, pnpm 11 (via `packageManager`), Python 3.14, uv 0.13 and Docker (local Postgres).

```bash
pnpm install && uv sync --all-packages
cp apps/web/.env.example apps/web/.env
cp apps/api/.env.example apps/api/.env
cp apps/ai-engine/.env.example apps/ai-engine/.env
docker compose up -d --wait postgres && pnpm --filter @repo/db db:migrate
```

Then fill in:

| File | Variable | Value |
|---|---|---|
| `apps/api/.env` | `AI_ENGINE_TOKEN` | `openssl rand -base64 32` |
| `apps/ai-engine/.env` | `AIE_SERVICE_TOKEN` | the same value |
| `apps/ai-engine/.env` | `AIE_OPENAI_COMPAT_API_KEY` | a free [Groq](https://console.groq.com/keys) key, for the fallback (`AIE_LLM_FALLBACK=openai_compatible`; leave that empty to run on one key) |
| `apps/ai-engine/.env` | `AIE_GEMINI_API_KEY` | a free key from [Google AI Studio](https://aistudio.google.com/apikey), made with your personal Google account, for the main model (`.env.example` sets `AIE_LLM_PROVIDER=gemini`) |
| `apps/ai-engine/.env` | `AIE_PLANT_ID_API_KEY` | optional but recommended, from [Kindwise](https://admin.kindwise.com): much better disease detection and care facts |
| `apps/ai-engine/.env` | `AIE_PLANTNET_API_KEY` | optional, from [Pl@ntNet](https://my.plantnet.org) (500 free requests a day; each check uses 2, one for the species and one for diseases) |

```bash
pnpm dev    # web http://localhost:3400, api :8890 (/docs), ai-engine :8900 (/docs)
```

The database only holds the daily count. Leave `DATABASE_URL` empty in `apps/api/.env` to run without it and without a daily limit.

To put it online, follow [docs/deploy.md](docs/deploy.md).

To try it on your phone, open the web app over your LAN (or a tunnel) and add that origin to `WEB_ORIGINS` in `apps/api/.env`. The camera button needs HTTPS on most phones.

## Choosing the LLM

| `AIE_LLM_PROVIDER` | Key | Cost | Notes |
|---|---|---|---|
| `gemini` (default) | `AIE_GEMINI_API_KEY` | free tier | The main model: 7/9 eval cases on prompt v7. `AIE_GEMINI_MODEL` (`gemini-3.5-flash-lite`). |
| `openai_compatible` (recommended fallback) | `AIE_OPENAI_COMPAT_API_KEY` | free tier (Groq) or free locally (Ollama) | Groq by default (`qwen/qwen3.8-27b`); for Ollama set `AIE_OPENAI_COMPAT_BASE_URL=http://localhost:11434/v1` and a vision model such as `qwen2.5vl:7b`. |
| `claude` | `AIE_ANTHROPIC_API_KEY` | paid API credits (separate from a Claude subscription) | Model: `AIE_CLAUDE_MODEL` (`claude-sonnet-5-5`). |

Set `AIE_LLM_FALLBACK` to a second provider to answer when the first is rate limited, down, slow or gives an unreadable answer. The ai-engine refuses to start if a chosen provider has no key.

**Privacy:** photos go only to Plant.id, Pl@ntNet and the LLM provider(s) you configure, and PlantSense itself never stores them. Those services have their own rules: Plant.id keeps photos for up to 6 months and may use them, and Gemini's free tier may use them to improve Google's products and may not serve people in the EEA, UK or Switzerland. The default Groq model is a preview, not meant for production. Keep the free tiers for personal testing.

## Known limits

- **Disease hints are only hints.** Pl@ntNet suggests diseases by name. On our test photos it was right for tomato late blight and zucchini powdery mildew, missed rose black spot, and wrongly suggested a rot on an aloe that only lacked light. The LLM checks each one against the photos. In a real test with a Wikimedia photo labelled "powdery mildew on maple leaf", Gemini and Pl@ntNet (70%) independently identified a white poplar leaf, whose felted white underside looks like mildew; the label is likely wrong, but the case shows how close the two look. Plant.id's health assessment is trained on plant diseases; add its key for real use.
- **Free tiers are small and sometimes busy.** In December 2026 about 1 in 7 first requests to `gemini-3.5-flash-lite` got a 503, and the larger Flash models did not answer at all. Groq's free daily tokens ran out after two to three eval runs. So a busy Gemini is retried once, then `gemini-3.1-flash-lite` and Groq are asked, and a model over its limit is skipped for a while. If all fail, the app asks you to try again. Check your Gemini limits at https://ai.dev/rate-limit.
- A check takes about 15–20 seconds.

## Evaluation

A labelled set of plant photos (diseases, healthy pet-toxic plants, multi-photo, blurred, not a plant) measures diagnosis quality. Cases live in `apps/ai-engine/evals/cases/`; photos are openly licensed, listed with URL and checksum in `apps/ai-engine/evals/photos.yaml`, and kept out of git in `test-data/eval/`.

```bash
pnpm --filter @repo/ai-engine eval:fetch     # download and verify the photos
pnpm --filter @repo/ai-engine eval:record    # re-record Pl@ntNet / Plant.id answers (uses their quotas)
pnpm --filter @repo/ai-engine eval           # run the configured LLM on recorded answers and score it
AIE_GEMINI_MODEL=gemini-3.5-flash pnpm --filter @repo/ai-engine eval --only aloe-etiolated
```

Scores: plant or not, species, health verdict, expected issue found, pet-toxicity safety (a toxic plant is never reported safe), care guide present, retake advice, seconds. Reports are saved in `test-data/eval-runs/`. One case at a time with a pause, because free tiers allow only a few requests a minute.

## Checks

```bash
pnpm turbo run lint typecheck test build    # what CI runs
pnpm codegen                                # regenerate the OpenAPI client and the diagnosis contract
```
