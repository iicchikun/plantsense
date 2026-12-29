# Deploy

Same layout as Bali Stays: one Vercel project per app, all from this repo, plus a small Neon database. Free plans everywhere. Because Gemini runs on its free tier, visitors in the EU, EEA, UK and Switzerland can open the example but not check their own plants.

| Part | Vercel project | Root Directory | URL |
|---|---|---|---|
| Web (Next.js) | `plantsense-web` | `apps/web` | https://plantsense-web.vercel.app |
| API (Hono) | `plantsense-api` | `apps/api` | https://plantsense-api.vercel.app |
| AI service (FastAPI) | `plantsense-engine` | `apps/ai-engine` | https://plantsense-engine.vercel.app |
| Daily counter | Neon free plan, AWS `ap-southeast-1` (Singapore) | | |

`plantsense.vercel.app` and `plantsense-ai.vercel.app` belong to other people. Before setting `AI_ENGINE_URL`, open the address's `/health` and check it answers `"service":"ai-engine"`: the api sends photos and its secret token there.

The browser calls the api directly; only the api may call the AI service (bearer token). API and AI functions run in Singapore (`sin1`), next to the database.

## 1. Before you start

- **Vercel:** a Hobby account signed in with the personal GitHub account that owns this repo. Hobby can't deploy private repos owned by a GitHub organization. Check Vercel's current terms before PlantSense earns money; Pro is the plan for commercial use.
- **Neon:** a free project in AWS `ap-southeast-1`, Postgres 18.
- **Gemini key:** use the `plant-sense` key in AI Studio's "Default Gemini Project", which is on the free tier (500 requests a day per Flash-Lite model in December 2026). The newer `plantsense` project is linked to a billing account and asks for prepayment, so a key from it won't work for free.
- **Groq:** the default model is a preview, not meant for production. Leave `AIE_LLM_FALLBACK` unset online; the backup Gemini model still answers when the main one is busy.
- **Privacy page:** `/privacy` names Google, Pl@ntNet and Vercel. Setting a Plant.id, Groq or Claude key sends photos to someone else, so change the page first. Google's terms also rule out apps aimed at people under 18.
- **Contact address:** choose one you are happy to publish. The website doesn't build on Vercel without it.

## 2. Create the database table

Copy Neon's **direct** connection string (host without `-pooler`), then run from the repo root:

```bash
DATABASE_URL_DIRECT='<neon direct url>' pnpm --filter @repo/db db:migrate
```

Vercel builds never migrate. Run this again after merging a change that adds a file to `packages/db/migrations`, before the code that needs it.

## 3. Create the three projects

In this order, so each one can use the address of the one before. Vercel → Add New → Project → import the `plantsense` repo → set the name and Root Directory from the table above → add the variables below for **Production** → Deploy. The framework, build and region come from each app's `vercel.json`. Keep "Include files outside the Root Directory" on and Node.js at 24.x.

Make the two shared secrets with `openssl rand -base64 32`. Paste keys straight into Vercel, marked Sensitive; never into chat, commits or screenshots.

**1. `plantsense-engine`**

| Variable | Value |
|---|---|
| `AIE_ENV` | `production` |
| `AIE_SERVICE_TOKEN` | a new secret |
| `AIE_LLM_PROVIDER` | `gemini` |
| `AIE_GEMINI_API_KEY` | the free-tier key from section 1 |
| `AIE_PLANTNET_API_KEY` | Pl@ntNet key |

**2. `plantsense-api`**

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` (so Vercel uses the pnpm version from `package.json`) |
| `WEB_ORIGINS` | `https://plantsense-web.vercel.app` |
| `TRUSTED_IP_HEADER` | `x-real-ip` (Vercel sets it to the visitor's address) |
| `COUNTRY_HEADER` | `x-vercel-ip-country` (turns the country rule on; required while Gemini is free) |
| `AI_ENGINE_URL` | `https://plantsense-engine.vercel.app` |
| `AI_ENGINE_TOKEN` | the same value as `AIE_SERVICE_TOKEN` |
| `DATABASE_URL` | Neon's **pooled** connection string (`-pooler` host) |
| `DAILY_CHECK_LIMIT` | `100` |

**3. `plantsense-web`**

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://plantsense-api.vercel.app` |
| `NEXT_PUBLIC_PRIVACY_EMAIL` | the contact address shown on the privacy page |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1` |

Then turn on the rate limit: `plantsense-api` → Firewall → new rule → path `/v1/diagnoses`, rate limit by IP, 10 requests per 10 minutes, action 429.

## 4. Check it

```bash
curl https://plantsense-engine.vercel.app/health
curl https://plantsense-api.vercel.app/health
```

Both answer `"status":"ok"` with the deployed commit as `version`. Then, on a phone: open the site, try the example, check one of your own plants, and check a blurry photo.

After this, every push to `main` deploys by itself. Branches never deploy.

## 5. How the limits work

| Limit | Where | Holds across instances |
|---|---|---|
| 10 checks per 10 minutes per visitor | Vercel Firewall | yes |
| 20 checks an hour per visitor | api, in memory | no, a second line of defence |
| `DAILY_CHECK_LIMIT` checks a day for everyone | one row per UTC day in Neon | yes |
| 500 requests a day per Gemini model | Google's free tier | yes |
| No checks from the EU, EEA, UK or Switzerland | api, by `COUNTRY_HEADER` | yes |

- The day starts at 00:00 UTC, which is 08:00 GMT+8.
- A check is counted just before the AI service is called, so rejected uploads don't count and failed checks do.
- If the counter can't be read, checks are refused rather than let through unlimited.
- Pl@ntNet's free 500 requests a day allow 250 checks, so keep the limit below that.

## 6. Opening it to Europe later

Google allows visitors there only on a paid Gemini project. In this order:

1. Turn on billing for a Google project, set a monthly spend cap, and in AI Studio → Logs → Settings keep both storage switches off (projects created since 26 October 2026 may store every request, photos included).
2. Put that project's key in `plantsense-engine`.
3. Change the privacy page: on a paid project Google doesn't use the photos to improve its products and keeps them for up to 55 days to detect misuse. Remove the country paragraph, and the "may use them" part of the note on the home page.
4. Remove `COUNTRY_HEADER` from `plantsense-api` and redeploy.

## 7. Other things to know

- Vercel functions accept requests up to 4.5 MB. The browser shrinks photos to 1280 px first, so three normally fit in about 2 MB.
- Functions may run for 300 s; a check gives up after 100 s.
- Model cooldowns live in memory, so each instance learns on its own that a model is over its limit.
- Runtime logs are kept for one hour on Hobby.
- **Rollback:** Vercel → project → Deployments → Instant Rollback. Migrations only go forward.
