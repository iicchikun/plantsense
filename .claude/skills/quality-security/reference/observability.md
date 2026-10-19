# Observability: logs, LLM cost, and the phase 2 stack

v1 has structured logs (pino in the api, structlog in the ai-engine) and per-call LLM token logging, with cost for Claude. Sentry, OpenTelemetry, Langfuse, latency metrics and SLOs are phase 2 (`PLAN.md` "Hardening", `V1_SCOPE.md`); every rule marked "(phase 2)" describes code that does not exist yet. Pick versions when the phase starts.

## Log JSON with a request id

**Why:** Logs you can filter by request turn a long hunt into a query.

```ts
// ❌ console.log("diagnosis failed", body, err)
// ✅ apps/api/src/http/logger.ts: pino child logger per request
export const requestLogger = createMiddleware<AppEnv>(async (c, next) => {
  const log = rootLogger.child({ requestId: c.var.requestId });
  c.set("log", log);
  const start = performance.now();
  await next();
  log.info({ method: c.req.method, path: c.req.path, status: c.res.status, ms: Math.round(performance.now() - start) }, "request");
});
```

`requestId()` from `hono/request-id` runs first in `createApp`. `rootLogger` redacts `req.headers.cookie`, `req.headers.authorization` and `*.token`. Handlers log through `c.var.log`; unhandled errors are logged once in `app.onError`. The ai-engine logs named structlog events (`ai_engine.start`, `specialist.failed`, `diagnosis.failed`, `llm.usage`, `llm.fallback`) with keyword fields; it does not yet configure a JSON renderer or receive the api's request id, so add both before the first deploy. Never log photo bytes or base64, IPs, prompts, tokens or request bodies.

## Log token usage for every LLM call, and cost for Claude

**Why:** Each diagnosis spends real money or free-tier quota; tokens per call are the first number to watch in v1.

```python
# apps/ai-engine/src/ai_engine/clients/gemini.py (openai_compat.py logs provider="openai_compatible")
log.info("llm.usage", provider="gemini", model=model, input_tokens=..., output_tokens=..., thinking_tokens=...)

# apps/ai-engine/src/ai_engine/clients/claude.py: the only provider with a price
cost = llm_cost_usd(
    model,
    input_tokens=usage.input_tokens + cached + written,
    cached_tokens=cached,
    cache_write_tokens=written,
    output_tokens=usage.output_tokens,
)
# Counts and cost only; prompts, photos and answers are never logged
log.info("llm.usage", model=model, input_tokens=usage.input_tokens, cache_read_input_tokens=cached,
         cache_creation_input_tokens=written, output_tokens=usage.output_tokens, cost_usd=cost)
```

Every provider logs `llm.usage` right after the call returns, before the refusal and truncation checks, so those are counted too. `cost_usd` exists only for Claude: prices live in `PRICES` in `core/cost.py` (Anthropic models only); add a model there before switching `AIE_CLAUDE_MODEL` (`test_cost.py` covers it). Never log a guessed cost for Gemini, Groq or Ollama. `llm.fallback` (with the error `code`) marks a diagnosis the fallback provider answered.

## Set Sentry v11 `dataCollection` explicitly (phase 2)

**Why:** v11 removed `sendDefaultPii`; leaving `dataCollection` unset collects user info, cookies, all HTTP bodies (our multipart photos) and gen-AI inputs and outputs.

```ts
// ❌ Sentry.init({ dsn, sendDefaultPii: false })   // option no longer exists in v11
// ✅ later: apps/web/src/instrumentation-client.ts and an api instrument.ts
Sentry.init({
  dsn,
  release: gitSha,
  dataCollection: { userInfo: false, cookies: false, httpBodies: [], genAI: { inputs: false, outputs: false } },
  beforeSend: scrubEvent,
});
```

A new DSN or env var goes through `apps/web/src/lib/env.ts` or `apps/api/src/env.ts`, never a raw `process.env` read.

## Upload source maps per release and hide them from the public (phase 2)

**Why:** Minified stack traces are useless; public source maps leak code.

Later: wrap `nextConfig` with `withSentryConfig` and an auth token held only as a CI secret; use the git SHA as `release` in web, api (`GIT_SHA`) and ai-engine (`AIE_GIT_SHA`) so one deploy is one release; do not serve `.map` files publicly.

## Scrub Python events with the EventScrubber (phase 2)

**Why:** ai-engine errors carry base64 photos, image content blocks and vendor payloads in locals and extras.

```python
# later: apps/ai-engine/src/ai_engine/entrypoints/http/telemetry.py
sentry_sdk.init(
    dsn=settings.sentry_dsn, release=settings.git_sha, send_default_pii=False, include_local_variables=False,
    event_scrubber=EventScrubber(denylist=[*DEFAULT_DENYLIST, "images", "data", "photos", "source"], recursive=True),
)
```

The DSN becomes an `AIE_SENTRY_DSN` setting in `settings.py`.

## Propagate one trace from web to api to ai-engine (phase 2)

**Why:** "The check took 30 seconds" is only debuggable if the browser submit, the api call, the vendor calls and the model call share a trace id.

Later: inject W3C `traceparent` in `createAiEngine`'s `fetch` to `/v1/diagnoses` and extract it in the ai-engine; give vendor calls child spans (`plant_id.assess`, `plantnet.identify`, `perenual.lookup`, `gemini.reconcile` / `openai_compat.reconcile` / `claude.reconcile`) with status and duration only. One OTel SDK per process (Sentry v11 builds on OTel); `tracePropagationTargets` never includes third-party origins; never put photo data in span attributes or baggage.

## Trace every LLM call in Langfuse without photos (phase 2)

**Why:** Prompt changes, cost per diagnosis and judge scores need per-call traces; the traces must not hold photos.

```python
# ❌ @observe() on a function whose arguments are the photos
# ✅ later: input and output capture off, metadata only
@observe(name="gemini.reconcile", capture_input=False, capture_output=False)
```

Record provider, model, `DIAGNOSE_PROMPT_VERSION`, token usage, cost (Claude only), finish or stop reason, whether the fallback answered, and duration; tag traces with `prompt_version`, `provider` and `model` so evals and production costs compare.

## Measure diagnosis latency and cost per request (phase 2)

**Why:** Users wait on one screen with a spinner; total time and the slowest specialist matter more than averages.

| Metric | Definition | Source |
|---|---|---|
| `diagnosis.duration_ms` | api receives upload → response sent | the api `request` log line already has `ms` |
| `diagnosis.specialist_duration_ms` | per vendor call, with `vendor` and `status` | ai-engine |
| `diagnosis.llm_duration_ms` | model call start → parsed output, per provider (fallback included) | ai-engine |
| `diagnosis.specialist_failure_rate` | `failed` outcomes / calls, per vendor | `specialist.failed` logs |
| `diagnosis.cost_usd` | Claude tokens × `PRICES` (other providers: tokens only, priced by their plan) + vendor call price | `llm.usage` logs |

Attributes: `health`, `photo_count`, `provider`, `model`, `prompt_version` and `release` only.

## Define SLOs and alert on burn rate (phase 2)

**Why:** Alerts on every error wake someone for nothing; burn-rate alerts fire only when users are hurt.

Later, after a week of real traffic: pick targets for api availability, diagnosis success (a valid result, `uncertain` included) and p95 duration (the ai-engine budget is 90 s, the api timeout 100 s). Page on a fast burn, ticket on a slow burn, and alert on 401 spikes at the ai-engine, one vendor failing for 15 minutes, and daily Claude spend over budget.

## Sources
- https://getpino.io/#/docs/redaction
- https://www.structlog.org/en/stable/logging-best-practices.html
- https://docs.sentry.io/platforms/javascript/migration/v10-to-v11/
- https://docs.sentry.io/platforms/python/data-management/sensitive-data/
- https://langfuse.com/docs/observability/features/masking
