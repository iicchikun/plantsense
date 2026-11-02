# PlantSense

Take or pick one to three photos of a plant on your phone and find out what it is, whether it looks sick, what to do about it and how to care for it.

Specialist plant models (Plant.id, Pl@ntNet) name the species and suggest diseases, and the Perenual care database adds care facts for the named species. A vision LLM (Groq's free tier with Gemini as fallback, or Ollama or Claude) checks those against the photos and writes plain-language advice.

## What you get

For every photo set, on one phone-friendly screen:

- **What the plant is**: common and scientific name, how sure the match is, a sentence or two about it and a link to its page.
- **Health check**: healthy, needs attention or not sure yet; each likely issue with the evidence in the photos and whether the specialist models agree; next steps ordered by urgency.
- **Care guide**: light, water, soil, temperature and humidity, a few tips, and toxicity for pets and people (cautious: "unknown" rather than a guess).
- **Retake advice** when a better photo would change the answer, and **what each specialist saw** (Plant.id, Pl@ntNet, Perenual), or why it was skipped.

It is an AI estimate from photos, not a lab diagnosis.

## How it works

```
apps/web (Next.js) ──► apps/api (Hono) ──► apps/ai-engine (Python, FastAPI)
  camera, resize          checks photos,       ├── Plant.id + Pl@ntNet, in parallel (optional)
  result screen           rate limits          ├── Perenual care facts for the named species (optional)
                                               └── LLM: Gemini | Groq / Ollama | Claude (+ optional fallback)
```

- The browser resizes each photo to ≤1280 px JPEG (which also drops GPS and other EXIF) and posts it to the api.
- The api checks each file is a real JPEG or PNG of ≤4 MB, allows 20 checks an hour per address, and forwards to the ai-engine.
- The ai-engine asks the photo specialists, looks up the most confident species in Perenual (by name only, no photos), then asks the LLM, and returns one validated result. A missing or failing specialist never fails the check.
- The result's shape is defined once in `packages/diagnosis-contract` (Zod), with the Python models generated from it.

More detail: [PLAN.md](PLAN.md) (architecture and phases), [V1_SCOPE.md](V1_SCOPE.md) (what v1 includes), [CLAUDE.md](CLAUDE.md) (how to work in this repo, with best-practice skills per stack in `.claude/skills/`).

## Run it locally

Needs Node 24, pnpm 11 (via `packageManager`), Python 3.14 and uv 0.13.

```bash
pnpm install && uv sync --all-packages
cp apps/web/.env.example apps/web/.env
cp apps/api/.env.example apps/api/.env
cp apps/ai-engine/.env.example apps/ai-engine/.env
```

Then fill in:

| File | Variable | Value |
|---|---|---|
| `apps/api/.env` | `AI_ENGINE_TOKEN` | `openssl rand -base64 32` |
| `apps/ai-engine/.env` | `AIE_SERVICE_TOKEN` | the same value |
| `apps/ai-engine/.env` | `AIE_OPENAI_COMPAT_API_KEY` | a free [Groq](https://console.groq.com/keys) key, for the main model (`.env.example` sets `AIE_LLM_PROVIDER=openai_compatible`) |
| `apps/ai-engine/.env` | `AIE_GEMINI_API_KEY` | a free key from [Google AI Studio](https://aistudio.google.com/apikey), made with your personal Google account, for the fallback (`AIE_LLM_FALLBACK=gemini`; leave that empty to run on one key) |
| `apps/ai-engine/.env` | `AIE_PLANT_ID_API_KEY` | optional but recommended, from [Kindwise](https://admin.kindwise.com): much better disease detection and care facts |
| `apps/ai-engine/.env` | `AIE_PLANTNET_API_KEY` | optional, from [Pl@ntNet](https://my.plantnet.org) (500 free identifications a day); also gives Perenual the species name it needs |
| `apps/ai-engine/.env` | `AIE_PERENUAL_API_KEY` | optional, from [Perenual](https://perenual.com/docs/api) (free: 100 requests a day, 2 per check, personal use) |

```bash
pnpm dev    # web http://localhost:3400, api :8890 (/docs), ai-engine :8900 (/docs)
```

To try it on your phone, open the web app over your LAN (or a tunnel) and add that origin to `WEB_ORIGINS` in `apps/api/.env`. The camera button needs HTTPS on most phones.

## Choosing the LLM

| `AIE_LLM_PROVIDER` | Key | Cost | Notes |
|---|---|---|---|
| `gemini` (code default if unset) | `AIE_GEMINI_API_KEY` | free tier | The recommended fallback. Model: `AIE_GEMINI_MODEL` (`gemini-flash-lite-latest`). |
| `openai_compatible` (recommended main model) | `AIE_OPENAI_COMPAT_API_KEY` | free tier (Groq) or free locally (Ollama) | Groq by default (`qwen/qwen3.8-27b`); for Ollama set `AIE_OPENAI_COMPAT_BASE_URL=http://localhost:11434/v1` and a vision model such as `qwen2.5vl:7b`. |
| `claude` | `AIE_ANTHROPIC_API_KEY` | paid API credits (separate from a Claude subscription) | Model: `AIE_CLAUDE_MODEL` (`claude-sonnet-5-5`). |

Set `AIE_LLM_FALLBACK` to a second provider to answer when the first is rate limited, down or slow. The ai-engine refuses to start if a chosen provider has no key.

**Privacy:** photos go only to Plant.id, Pl@ntNet and the LLM provider(s) you configure, and are never stored. Perenual receives only a species name. Gemini's and Groq's free tiers may use inputs to improve their models, so use them for personal testing only; switch to a paid tier, Claude or local Ollama before other people use the app.

## Known limits

- **Without Plant.id there is no dedicated disease model.** The LLM judges disease from the photos alone and Pl@ntNet only names species. In a real test with a Wikimedia photo labelled "powdery mildew on maple leaf", Gemini and Pl@ntNet (70%) independently identified a white poplar leaf, whose felted white underside looks like mildew; the label is likely wrong, but the case shows how close the two look. Plant.id's health assessment is trained on plant diseases; add its key for real use.
- **Perenual's free plan covers species IDs 1–3000, which run alphabetically:** roughly genera A to Fi (Japanese maple yes; Monstera and tomato no). Other plants show "Not in Perenual's free species list" and the LLM writes the care guide on its own.
- Perenual needs a species name from Plant.id or Pl@ntNet, so without either key it is skipped.
- **Gemini's free tier is small and per model.** `gemini-flash-latest` allowed 20 requests a day in October 2026 and in November often missed a 45-second deadline (504), so the default is `gemini-flash-lite-latest`, which answered in about 3–60 seconds. Lite named the expected problem in only 1 of 4 eval cases against Groq's 4 of 4, which is why it is the fallback. Check your limits at https://ai.dev/rate-limit.
- A check takes about 15–20 seconds.

## Evaluation

A labelled set of plant photos (diseases, healthy pet-toxic plants, multi-photo, blurred, not a plant) measures diagnosis quality. Cases live in `apps/ai-engine/evals/cases/`; photos are openly licensed, listed with URL and checksum in `apps/ai-engine/evals/photos.yaml`, and kept out of git in `test-data/eval/`.

```bash
pnpm --filter @repo/ai-engine eval:fetch     # download and verify the photos
pnpm --filter @repo/ai-engine eval:record    # re-record Pl@ntNet / Perenual / Plant.id answers (uses their quotas)
pnpm --filter @repo/ai-engine eval           # run the configured LLM on recorded answers and score it
AIE_GEMINI_MODEL=gemini-3.5-flash pnpm --filter @repo/ai-engine eval --only aloe-etiolated
```

Scores: plant or not, species, health verdict, expected issue found, pet-toxicity safety (a toxic plant is never reported safe), care guide present, retake advice, seconds. Reports are saved in `test-data/eval-runs/`. One case at a time with a pause, because free tiers allow only a few requests a minute.

## Checks

```bash
pnpm turbo run lint typecheck test build    # what CI runs
pnpm codegen                                # regenerate the OpenAPI client and the diagnosis contract
```
