# PlantSense

Take or pick one to three photos of a plant on your phone and find out what it is, whether it looks sick, what to do about it and how to care for it. Specialist plant models (Plant.id, Pl@ntNet) name the species, suggest diseases and supply care facts; Claude checks them against the photos and writes plain-language advice.

- Architecture and phases: [PLAN.md](PLAN.md)
- What v1 includes: [V1_SCOPE.md](V1_SCOPE.md)
- How to work in this repo (and the skills per stack): [CLAUDE.md](CLAUDE.md)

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
| `apps/ai-engine/.env` | `AIE_ANTHROPIC_API_KEY` | an Anthropic API key (required) |
| `apps/ai-engine/.env` | `AIE_PLANT_ID_API_KEY` | optional, from [Kindwise](https://admin.kindwise.com) |
| `apps/ai-engine/.env` | `AIE_PLANTNET_API_KEY` | optional, from [Pl@ntNet](https://my.plantnet.org) |

```bash
pnpm dev    # web http://localhost:3400, api :8890 (/docs), ai-engine :8900 (/docs)
```

To try it on your phone, open the web app over your LAN (or a tunnel) and add that origin to `WEB_ORIGINS` in `apps/api/.env`. The camera button needs HTTPS on most phones.

## Checks

```bash
pnpm turbo run lint typecheck test build    # what CI runs
pnpm codegen                                # regenerate the OpenAPI client and the diagnosis contract
```
