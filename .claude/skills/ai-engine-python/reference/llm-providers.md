# Diagnosis model providers: Gemini, OpenAI-compatible, Claude, and fallback

The diagnosis is written by one configured model. `AIE_LLM_PROVIDER` picks it: `gemini` (the default, also in `.env.example`), `openai_compatible` (Groq, `.env.example`'s fallback) or `claude`. `AIE_LLM_FALLBACK` optionally names a second provider. Pins: `google-genai>=2.31,<3`, `openai>=3.35,<4`, `anthropic>=1.14,<2`. The Claude provider has its own reference: [claude-sdk.md](claude-sdk.md).

| Provider | Client module | Key | Model setting (default) | Other settings |
|---|---|---|---|---|
| `gemini` | `clients/gemini.py` (google-genai) | `AIE_GEMINI_API_KEY` | `AIE_GEMINI_MODEL` (`gemini-3.5-flash-lite`), `AIE_GEMINI_BACKUP_MODEL` (`gemini-3.1-flash-lite`) | |
| `openai_compatible` | `clients/openai_compat.py` (openai `AsyncOpenAI`) | `AIE_OPENAI_COMPAT_API_KEY` | `AIE_OPENAI_COMPAT_MODEL` (`qwen/qwen3.8-27b`) | `AIE_OPENAI_COMPAT_BASE_URL` (`https://api.groq.com/openai/v1`; Ollama: `http://localhost:11434/v1`) |
| `claude` | `clients/claude.py` (anthropic) | `AIE_ANTHROPIC_API_KEY` | `AIE_CLAUDE_MODEL` (`claude-sonnet-5-5`) | |

## Pick the provider in settings and refuse to start without its key

**Why:** A missing key should fail the deploy, not the first user's diagnosis.

❌ Wrong
```python
gemini_api_key: SecretStr | None = None  # checked only when the first call fails
```

✅ Right
```python
# settings.py
llm_provider: LlmProvider = "gemini"
llm_fallback: LlmProvider | None = None

@model_validator(mode="after")
def _llm_keys_present(self) -> Self:
    ...  # raises when llm_provider or llm_fallback has no key
```
- `LlmProvider = Literal["gemini", "openai_compatible", "claude"]`; a new provider adds a value, a key, a model setting and a client module.
- Model names and the OpenAI-compatible base URL are settings; timeouts stay module constants.
- `AIE_DIAGNOSE_MODEL` / `diagnose_model` is gone; use the provider's own model setting.
- `tests/unit/test_settings_llm.py` covers the defaults and the missing-key refusal.

## Build every provider's client on the lifespan's AsyncExitStack

**Why:** Only the chosen providers need a client, and each must close on shutdown.

```python
# entrypoints/http/deps.py _reconciler(); app.py passes the lifespan's stack
case "gemini":
    client = gemini.gemini_client(_required(settings.gemini_api_key))
    stack.push_async_callback(client.aio.aclose)
case "openai_compatible":
    compat = await stack.enter_async_context(openai_compat.openai_compat_client(base_url, key))
```
- `models_in_order` lists the models to ask: the provider, `AIE_GEMINI_BACKUP_MODEL` right after Gemini, then the fallback provider. `build_diagnosers` opens each one and joins them with `model_chain`.
- Each reconciler is a lambda binding client, model and system prompt, so the job sees only `(photos, sources) -> Diagnosis`.
- Never build a provider client at import time or per request.

## Give every provider the same prompt, evidence and Diagnosis schema

**Why:** Switching provider must change who answers, not what they are asked or what shape comes back.

- System prompt: `prompts/diagnose.system.v8.md` (`DIAGNOSE_PROMPT_VERSION`), loaded once by `jobs/assets.py`.
- User turn: every photo first, then `core.prompt.render_evidence(sources, len(photos))` (the specialist results inside `wrap_untrusted`).
- Output: the generated `Diagnosis`; every provider validates it strictly and never repairs JSON.
- Never add provider-specific wording to the prompt; a prompt change is a new version for all three.

## Gemini: ask for JSON with the Diagnosis schema through google-genai

**Why:** `response_json_schema` makes Gemini answer in the contract's shape; pydantic still validates it.

```python
# clients/gemini.py reconcile()
resp = await llm.aio.models.generate_content(
    model=model,
    contents=[*map(_image, photos), render_evidence(sources, len(photos))],  # image Parts, then the evidence text
    config=types.GenerateContentConfig(
        system_instruction=system,
        response_mime_type="application/json",
        response_json_schema=Diagnosis.model_json_schema(),
    ),
)
return Diagnosis.model_validate_json(resp.text or "")
```
- One `genai.Client` per process with `HttpOptions(timeout=45_000)` (milliseconds, `TIMEOUT_MS`).
- Images are `types.Part.from_bytes` from `core.photos.photo_bytes`.
- Check `finish_reason` and `prompt_feedback.block_reason` before reading `resp.text`.

## OpenAI-compatible: JSON mode plus the schema in the system prompt

**Why:** Groq, Ollama and OpenRouter share the Chat Completions API but not structured outputs, so JSON mode plus strict validation is the common ground.

```python
# clients/openai_compat.py reconcile()
resp = await llm.chat.completions.create(
    model=model,
    response_format={"type": "json_object"},
    messages=[
        {"role": "system", "content": with_json_instructions(system)},  # appends the JSON Schema
        {"role": "user", "content": [*map(_image, photos), {"type": "text", "text": evidence}]},
    ],
)
```
- `openai_compat_client(base_url, api_key)`: `AsyncOpenAI` with `Timeout(30.0, connect=3.0)` and `max_retries=0`, so a failure reaches the fallback within the job budget.
- Images go as `data:<media type>;base64,...` URLs; pass `photo.data` through, never re-encode.
- The model must accept images; a text-only model on Groq or Ollama fails every diagnosis.
- Ollama needs any non-empty key; the base URL decides where photos go.

## Map each provider's failures to the same DiagnosisError codes

**Why:** apps/api and `with_fallback` read only the code, never the SDK.

| Code (status) | Gemini | OpenAI-compatible | Claude |
|---|---|---|---|
| `llm_rate_limited` (503) | `errors.APIError` code 429 | `openai.RateLimitError` | `anthropic.RateLimitError` |
| `llm_unavailable` (503) | `errors.APIError` code ≥ 500, `httpx.TransportError` | `openai.InternalServerError`, `openai.APIConnectionError` | `anthropic.InternalServerError`, `anthropic.APIConnectionError` |
| `llm_timeout` (504) | `httpx.TimeoutException` | `openai.APITimeoutError` | `anthropic.APITimeoutError` |
| `llm_refused` (422) | finish SAFETY, PROHIBITED_CONTENT, BLOCKLIST, SPII, or a block reason | finish `content_filter` or no choice | stop `refusal` |
| `llm_truncated` (502) | finish MAX_TOKENS | finish `length` | stop `max_tokens` |
| `llm_unparseable` (502) | `ValidationError` | `ValidationError` | `parsed_output is None` |

- Any other SDK error propagates as a 500. Don't add a bare `except Exception`.
- Error messages are fixed user-facing text; never include the key, base URL or response body.

## Fall back only when the primary is rate limited, down, slow or unreadable

**Why:** A refusal would be the same from a second model; capacity problems and unreadable answers are worth a second call.

```python
# jobs/model_chain.py
def model_chain(first: Reconcile, *others: Reconcile) -> Reconcile:
    return reduce(with_fallback, map(with_cooldown, others), with_cooldown(with_retry(first)))
```
❌ Wrong: retrying the whole `diagnose` job or falling back on `llm_refused`.
✅ Right: the next model is asked inside the same `DIAGNOSE_BUDGET_S`, with the specialists' results reused.
- `with_retry` asks the first model once more after 1 s, only on `llm_unavailable` that failed within 5 s.
- `with_cooldown` skips a model after `llm_rate_limited`, for the provider's `retry-after` (60 s when absent, 30 min at most). It is kept in memory, so each process learns it separately.
- `with_fallback` moves on only on a code in `RECOVERABLE`; the last model's error propagates.
- Every model's timeout must fit: two Gemini calls (20 s each) and Groq (30 s) stay under the 90 s budget.
- Claude's server-side `fallbacks="default"` is separate and stays on.

## Log llm.usage for every provider, with cost only for Claude

**Why:** Token counts per provider are the first numbers to compare; only Anthropic prices are in `core/cost.py`.

```python
# clients/gemini.py; counts only, prompts, photos and answers are never logged
log.info("llm.usage", provider="gemini", model=model, input_tokens=..., output_tokens=..., thinking_tokens=...)
```
- OpenAI-compatible logs `provider="openai_compatible"`, model and input/output tokens.
- Claude logs model, tokens, cache counts and `cost_usd` (see [claude-sdk.md](claude-sdk.md)).
- Never add `cost_usd` for a free-tier or local model from a guess.

## Use free tiers for personal testing only

**Why:** Gemini's free tier may use inputs (user photos) to improve Google's products and may not serve users in the EEA, UK or Switzerland, which are target markets. Groq's `qwen/qwen3.8-27b` is a preview model that Groq says not to use in production, and its free limits fail real traffic.

- Groq's and Gemini's free tiers are for testing with your own photos.
- Before real users: a paid Gemini or Groq tier, Claude, or a local Ollama.
- Gemini's free tier is about 20 requests a day per project per model (Oct 2026, `gemini-flash-latest`) and bursts get 429/503; each model has its own quota, and `gemini-2.5-*` is closed to new users. Groq's free tier allows 100 requests a day and 8,000 tokens a minute, and its daily token limit runs out sooner (about 2 to 3 eval runs, Dec 2026). `gemini-flash-latest` also kept missing its 45 s deadline with a 504 in Nov 2026. The default is pinned to `gemini-3.5-flash-lite`: on 2026-12-29 with prompt v7 it fully passed 7/9 twice (issues 4/4, pet safety 4/4, 3 to 7 s), while about 1 in 7 first requests got a 503 and the larger Flash models did not answer. That is why Gemini is first and Groq (best 6/9, before v7) the fallback.
- Photos go only to Plant.id, PlantNet and the configured provider(s): Google (Gemini), the OpenAI-compatible host (Groq by default, or local Ollama) and/or Anthropic. Changing the base URL changes who receives photos; treat it as adding a vendor.

## Fake each SDK at the client seam in tests

**Why:** A fake with the SDK's call shape records the request and needs no network or key.

```python
# tests/unit/test_gemini.py: FakeGemini exposes aio.models.generate_content and records kwargs
llm = FakeGemini(text=diagnosis().model_dump_json())
assert await gemini.reconcile(cast("genai.Client", llm), model=..., system="system",
                              photos=[JPEG], sources=sources()) == diagnosis()

# tests/unit/test_openai_compat.py: FakeChat exposes chat.completions.create
```
- Assert the request shape (image parts or data URLs first, then the fenced evidence; JSON mode or schema config) and each finish reason or error mapped to its code.
- `tests/unit/test_fallback.py` tests the model chain with plain async functions and a fake clock: fallback on the four recoverable codes, never on refused or truncated. Groq reports its own invalid JSON as a 400 `json_validate_failed`, which `openai_compat` maps to `llm_unparseable`.
- `tests/conftest.py` sets `AIE_GEMINI_API_KEY` and clears the other provider variables, so `Settings()` builds with the default provider.
- Never patch SDK internals, and never let a unit test reach a real provider.

## Sources
- https://googleapis.github.io/python-genai/
- https://ai.google.dev/gemini-api/docs/structured-output
- https://ai.google.dev/gemini-api/terms
- https://github.com/openai/openai-python
- https://console.groq.com/docs/openai
- https://github.com/ollama/ollama/blob/main/docs/openai.md
