# Anthropic Python SDK and Claude models

Pin `anthropic>=1.14,<2`. The 1.x SDK changes these things:
- It needs Python 3.10 or newer.
- It is built on `httpx2`, not `httpx`.
- It removed `temperature`, `top_p` and `top_k` from the call signatures.
- On async raw responses, reading the body is awaited.

Claude is one of three diagnosis providers (`AIE_LLM_PROVIDER=claude`; the default is `gemini`, see [llm-providers.md](llm-providers.md)). This file covers the Claude provider. All Claude code lives in `clients/claude.py`: `llm_client()` builds the client and `reconcile()` makes the one call per diagnosis.

| Use | Model ID | $ in / out per 1M tokens | Notes |
|---|---|---|---|
| Diagnosis: reconcile Plant.id / PlantNet / Perenual with the photos, write advice | `claude-sonnet-5-5` (`settings.claude_model`, `AIE_CLAUDE_MODEL`) | 2 / 10 | rejects non-default sampling params |
| Later (next step for the eval harness): eval judges, prompt authoring help | `claude-opus-5-5` | 4 / 20 | offline only; thinking cannot be disabled |

Use the exact IDs above, with no date suffix. Prices live in `core/cost.py` `PRICES`; update them there when they change.

## Use one AsyncAnthropic client per process with explicit timeouts and retries

**Why:** The default timeout is 10 minutes. A live product needs tighter bounds, and one pooled client per process.

❌ Wrong
```python
async def reconcile(photos: Sequence[EncodedPhoto]) -> Diagnosis:
    llm = anthropic.AsyncAnthropic()  # new pool per call, 10 min timeout
```

✅ Right
```python
# clients/claude.py; entered once on the lifespan's AsyncExitStack
def llm_client(api_key: SecretStr) -> anthropic.AsyncAnthropic:
    return anthropic.AsyncAnthropic(
        api_key=api_key.get_secret_value(),
        timeout=anthropic.Timeout(60.0, connect=3.0),
        max_retries=2,
    )
```
- Retries can stretch one call well past 60 s, so the job's `DIAGNOSE_BUDGET_S` (90 s) is the real ceiling.
- If you build a custom HTTP client, use `anthropic.DefaultAsyncHttpxClient`. A client object from the old `httpx` package is rejected.

## Get structured output with messages.parse and the generated Diagnosis

**Why:** The JSON comes back schema-valid and typed. You write no regex and no repair loop.

❌ Wrong
```python
resp = await llm.messages.create(model=model, max_tokens=2048, messages=[...])
diagnosis = json.loads(resp.content[0].text)  # breaks on prose or fences
```

✅ Right
```python
# clients/claude.py reconcile()
resp = await llm.beta.messages.parse(
    model=model,
    max_tokens=MAX_TOKENS,  # 16_000
    betas=[FALLBACK_BETA],  # "server-side-fallback-2026-07-01"
    fallbacks="default",
    output_config={"effort": "medium"},
    system=system,
    messages=[{"role": "user", "content": [*map(_image, photos), evidence]}],
    output_format=Diagnosis,
)
```
- `Diagnosis` is the generated model from `diagnosis_contract`. Its Zod source avoids numeric and length constraints so structured output accepts it.
- The call goes through `llm.beta` because server-side fallback (`fallbacks="default"`) is a beta on the Claude API.
- `system` is the text of `prompts/diagnose.system.v3.md`, the same prompt every provider gets, bound once in `deps.build_diagnosers`.

## Send photos as image blocks before the text

**Why:** Claude reads images best when they come before the question, and base64 blocks need no public URL for a private photo.

```python
def _image(photo: EncodedPhoto) -> BetaImageBlockParam:
    return {
        "type": "image",
        "source": {"type": "base64", "media_type": photo.media_type.value, "data": photo.data},
    }

evidence: BetaTextBlockParam = {"type": "text", "text": render_evidence(sources)}
```
- The user turn is every photo, then one text block from `core.prompt.render_evidence` (specialist results inside `wrap_untrusted("specialist_results", ...)`).
- The photos arrive already base64-encoded in `DiagnoseRequest`; pass `photo.data` through, never re-encode.
- Photos dominate input tokens. The browser resizes them to at most 1280 px; measure tokens and accuracy before changing that size.

## Don't send sampling params, prefill or forced tool_choice to 5.5 models

**Why:** On the 5.5 models these all return 400:
- non-default `temperature`/`top_p`/`top_k` on Sonnet 5.5 and Haiku 5.5;
- assistant prefill;
- `tool_choice` of `any` or `tool` on Opus 5.5 and Sonnet 5.5.

❌ Wrong
```python
await llm.messages.create(..., temperature=0, tool_choice={"type": "tool", "name": "emit"},
                          messages=[*msgs, {"role": "assistant", "content": "{"}])
```

✅ Right
```python
await llm.beta.messages.parse(..., messages=msgs, output_format=Diagnosis)
```
`tests/unit/test_claude.py` asserts `"temperature" not in kwargs`. The diagnose call uses no tools.

## Control latency with effort, not with thinking budgets

**Why:** `budget_tokens` returns 400 on the 5.x models. `output_config.effort` is the only control.

```python
output_config={"effort": "medium"}  # diagnosis today
output_config={"effort": "low"}  # later: only with an eval run showing accuracy holds
```

## Put stable content first and cache it

**Why:** The cache is a prefix match over `tools` → `system` → `messages`, and cache reads cost about 10% of the base price.

❌ Wrong
```python
system = f"Today is {datetime.now()}. {prompt}"  # timestamp breaks every cache hit
```

✅ Right
```python
# the system prompt is the fixed file text; photos and evidence change, so they go last
messages=[{"role": "user", "content": [*map(_image, photos), evidence]}]
```
- No `cache_control` is set today: the v3 system prompt is a few hundred tokens, below the minimum cacheable prefix.
- Add a `cache_control` breakpoint on the system block once the stable prefix is long enough, and check `usage.cache_read_input_tokens` (already logged in `llm.usage`).

## Check stop_reason before reading content

**Why:** `max_tokens` truncates the output, and `refusal` returns HTTP 200 with no usable answer.

```python
match resp.stop_reason:
    case "refusal":
        raise DiagnosisError("llm_refused", 422, "These photos could not be analysed")
    case "max_tokens":
        raise DiagnosisError("llm_truncated", 502, "The diagnosis came back incomplete")
    case _:
        pass
if resp.parsed_output is None:
    raise DiagnosisError("llm_unparseable", 502, "The diagnosis came back unreadable")
return resp.parsed_output
```

## Catch typed errors from most to least specific

**Why:** 429s and timeouts have a clear meaning for the caller, but 400 and 404 are bugs. A single broad `except` hides the difference.

```python
try:
    resp = await llm.beta.messages.parse(...)
except anthropic.RateLimitError as e:
    raise DiagnosisError("llm_rate_limited", 503, "Too many checks right now") from e
except anthropic.APITimeoutError as e:
    raise DiagnosisError("llm_timeout", 504, "The diagnosis took too long") from e
except anthropic.InternalServerError as e:
    raise DiagnosisError("llm_unavailable", 503, "The model is unavailable") from e
```
These three codes are the ones `with_fallback` hands to `AIE_LLM_FALLBACK`. Any other `anthropic.APIError` propagates as a 500, which apps/api turns into 502 `diagnosis_failed`. Don't add a bare `except Exception`.

## Record tokens and cost on every call

**Why:** Cost per diagnosis and cache hit rate are the first numbers to watch, and they come only from `usage`.

```python
# clients/claude.py _log_usage(); counts and cost only
cost = llm_cost_usd(
    model,
    input_tokens=usage.input_tokens + cached + written,
    cached_tokens=cached,
    cache_write_tokens=written,
    output_tokens=usage.output_tokens,
)
log.info("llm.usage", model=model, input_tokens=usage.input_tokens,
         cache_read_input_tokens=cached, cache_creation_input_tokens=written,
         output_tokens=usage.output_tokens, cost_usd=cost)
```
- Only Claude logs `cost_usd`; Gemini and OpenAI-compatible calls log counts only.
- `core/cost.py` `llm_cost_usd` returns `None` for a model missing from `PRICES`; add the price when you add a model.
- Log `resp.model`, the model that actually answered, since fallback can switch it.
- Never log prompts, photos or answers.
- Later (phase 2): send the same numbers plus the prompt version to Langfuse, and count Plant.id and PlantNet calls, which bill per request, and Perenual calls (2 per check against the free plan's 100 a day).

## Count tokens with the API, not a local tokenizer

**Why:** Claude's tokenizer changes between model generations, so `tiktoken` estimates are wrong, and image tokens can't be estimated locally at all.

```python
n = (await llm.messages.count_tokens(model=settings.claude_model, system=system, messages=msgs)).input_tokens
```
Use it when sizing a prompt or photo change; the diagnose path doesn't call it.

## Sources
- https://platform.claude.com/docs/en/about-claude/models/overview.md
- https://platform.claude.com/docs/en/about-claude/models/migration-guide.md
- https://platform.claude.com/docs/en/build-with-claude/vision.md
- https://platform.claude.com/docs/en/build-with-claude/prompt-caching.md
- https://platform.claude.com/docs/en/build-with-claude/structured-outputs.md
- https://platform.claude.com/docs/en/build-with-claude/effort.md
- https://platform.claude.com/docs/en/api/errors.md
- https://github.com/anthropics/anthropic-sdk-python/blob/main/MIGRATION.md
- https://pypi.org/project/anthropic/ (1.14.0, 2026-10-14)
