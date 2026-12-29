# PlantSense

PlantSense is a mobile-first web app that tells you, from one to three photos, what your plant is, whether it looks sick, what to do about it and how to care for it. Read `PLAN.md` for the architecture and `V1_SCOPE.md` for what v1 includes. Build only what is in scope; the skills say how, `V1_SCOPE.md` says what.

## Skills

Best practices live in `.claude/skills/`. Load the skill for the area you are touching before writing code:

| Area | Skill |
|---|---|
| Any change (structure, commits, PRs) | `atom-approach` |
| Monorepo, tooling, CI, git workflow | `monorepo-workflow` |
| `apps/web`, `packages/ui` | `web-nextjs` |
| `apps/api`, `packages/db`, `packages/validators`, `packages/api-client`, `packages/diagnosis-contract` | `api-hono` |
| `apps/ai-engine` | `ai-engine-python` |
| Tests, security, privacy, observability | `quality-security` |

## Toolchain

Node 24 LTS, pnpm 11, Turborepo 2.11, TypeScript 6, Python 3.14 with uv 0.13. Internal packages use the `@repo/*` scope. Shared packages declare React only as a peer dependency.

## Local dev

```bash
pnpm install && uv sync --all-packages
docker compose up -d --wait postgres        # needed by the api tests; then pnpm --filter @repo/db db:migrate
pnpm dev                                    # web :3400, api :8890 (/docs), ai-engine :8900 (/docs)
pnpm turbo run lint typecheck test build    # what CI runs
pnpm codegen                                # OpenAPI spec + TS client, diagnosis-contract Zod → JSON Schema + Pydantic
```

Copy each app's `.env.example` to `.env`. The ai-engine needs the keys of its diagnosis models (`.env.example` uses Gemini, `AIE_GEMINI_API_KEY`, with Groq as `AIE_LLM_FALLBACK`, `AIE_OPENAI_COMPAT_API_KEY`); Plant.id and PlantNet keys are optional and the model works from the photos alone without them. uv must be 0.13.x (root `pyproject.toml` enforces it).

## Rules that always apply

- Follow the ATOM approach: Atomic Design for UI, idiomatic atomic layering for backend code, and atomic changes (one logical change per commit, every commit green).
- Apps never import from other apps; share code through `packages/`.
- Change `packages/diagnosis-contract` or the OpenAPI spec in its own commit, before the code that uses it.
- Only apps/ai-engine calls an LLM (Gemini, an OpenAI-compatible host such as Groq, or Claude), Plant.id or PlantNet. apps/api forwards; apps/web never calls a vendor.
- Photos go only to Plant.id, PlantNet and the configured LLM provider(s). Free tiers are for personal testing only (Gemini's may use inputs and may not serve the EEA, UK or Switzerland; our Groq model is a preview); online, the free Gemini tier is allowed only with `COUNTRY_HEADER` set in the api, which refuses those countries; use a paid tier before opening Europe. Any change to who receives photos or what is kept updates `apps/web/src/app/privacy/page.tsx` in the same PR. Never log photo bytes, base64 or EXIF; never store photos in v1.
- No PII in LLM prompts, analytics events or logs.
- Code comments: one line by default, three at most. No overengineering: no abstraction before its third use.
