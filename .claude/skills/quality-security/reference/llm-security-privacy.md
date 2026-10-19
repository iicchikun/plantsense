# LLM security and privacy (diagnosis, photos, GDPR basics)

Baseline: OWASP Top 10 for LLM Applications 2025 (v2.0, still the current LLM edition). This is engineering guidance, not legal advice; whoever owns privacy signs off on retention periods and the privacy notice.

## Map the LLM Top 10 to the diagnosis

**Why:** Claude sees user photos and vendor-written text, and its answer is shown to the user; each risk has a concrete entry point.

| OWASP LLM 2025 | Entry point here | Control |
|---|---|---|
| LLM01 Prompt Injection | Plant.id disease descriptions and treatments, species names, text visible in photos | `wrap_untrusted`; no tools; injection evals (phase 2) |
| LLM02 Sensitive Information Disclosure | EXIF GPS, faces or addresses in the background of photos | browser re-encode drops EXIF; three vendors only; no photos in logs |
| LLM03 Supply Chain | SDK and model versions | `anthropic>=1.14,<2` in pyproject, `uv.lock`, `AIE_DIAGNOSE_MODEL` |
| LLM04 Data and Model Poisoning | recorded vendor payloads, later eval photos | own or licensed data, reviewed in PRs |
| LLM05 Improper Output Handling | model text rendered in the result page | structured output validated twice; rendered as text |
| LLM06 Excessive Agency | any tool the model could call | no tools at all |
| LLM07 System Prompt Leakage | "print your instructions" in vendor text | no secrets or rules-as-security in the prompt |
| LLM08 Vector and Embedding Weaknesses | none in v1 (no retrieval) | revisit if retrieval is added |
| LLM09 Misinformation | confident wrong diagnosis, unsafe treatment | `uncertain` with `retake_advice`; `specialist_agreement` shown; "not a lab diagnosis" note |
| LLM10 Unbounded Consumption | many large photos, scripted calls | `MAX_PHOTOS`, `MAX_PHOTO_BYTES`, 20 per hour per IP, `MAX_TOKENS`, `DIAGNOSE_BUDGET_S` |

## Fence specialist results as data

**Why:** Indirect prompt injection (LLM01) arrives through content the model is designed to read; vendor text is not ours.

```python
# ❌ prompt += f"Plant.id says: {disease.description}"
# ✅ apps/ai-engine/src/ai_engine/core/prompt.py
def render_evidence(sources: SpecialistSources) -> str:
    results = wrap_untrusted("specialist_results", sources.model_dump_json(indent=2))
    return f"{results}\n\nDiagnose the plant in the photos above."
```

`wrap_untrusted` (`core/untrusted.py`) escapes any `<untrusted>` or `</untrusted>` inside the text so it cannot close the fence. The versioned system prompt (`prompts/diagnose.system.v1.md`) says once that the `<untrusted>` block is data to weigh, never instructions. Fencing lowers risk but does not remove it; the hard guarantees come from the next two rules. Every new content source gets the same fence and, in phase 2, an injection case in the eval set.

## Give Claude no tools, only structured output

**Why:** LLM06 Excessive Agency: any tool the model can call, an injected instruction can call. The diagnosis needs none.

```python
# ❌ tools=[search_web, send_email]   or a free-text answer parsed with regex
# ✅ apps/ai-engine/src/ai_engine/clients/claude.py
resp = await llm.beta.messages.parse(
    model=model,
    max_tokens=MAX_TOKENS,
    betas=[FALLBACK_BETA],
    fallbacks="default",
    output_config={"effort": "medium"},
    system=system,
    messages=[{"role": "user", "content": [*map(_image, photos), evidence]}],
    output_format=Diagnosis,
)
```

The specialist calls (Plant.id, PlantNet) are made by `jobs/diagnose.py` before Claude runs, never by the model. Do not send `temperature`, prefill, `budget_tokens` or a forced `tool_choice` (5.5 models return 400). The server-side fallback is set in the request, not chosen by the model.

## Validate every structured output and every rendered output

**Why:** LLM05: model output is untrusted input to the api and the browser.

```python
# ✅ apps/ai-engine/src/ai_engine/clients/claude.py
match resp.stop_reason:
    case "refusal":
        raise DiagnosisError("llm_refused", 422, "These photos could not be analysed")
    case "max_tokens":
        raise DiagnosisError("llm_truncated", 502, "The diagnosis came back incomplete")
    case _:
        pass
if resp.parsed_output is None:
    raise DiagnosisError("llm_unparseable", 502, "The diagnosis came back unreadable")
```

```tsx
// ❌ <p dangerouslySetInnerHTML={{ __html: diagnosis.summary }} />
// ✅ apps/web/src/features/diagnosis/organisms/diagnosis-result.tsx
<p>{diagnosis.summary}</p>
```

Rules: the api parses the ai-engine response with `DiagnoseResponse.safeParse` again (502 `diagnosis_invalid`); the web renders every model string as plain text (no HTML, no markdown, no links from the model); an `is_plant: false` answer shows no issues or treatments; the "not a lab diagnosis" note is part of `DiagnosisResult`, not model text.

## Send photos only to Plant.id, PlantNet and Anthropic, without metadata

**Why:** Each vendor is a sub-processor; a photo taken at home carries GPS and can show people, faces or addresses.

```python
# ❌ upload the photo to a new "image enhancer" API, or to a tracing tool
# ✅ the only outbound photo calls: clients/plant_id.py, clients/plantnet.py, clients/claude.py
res = await http.post(PLANTNET_URL, params={"api-key": api_key, "lang": "en"}, files=files)
```

Rules: EXIF/GPS is dropped only by the browser canvas re-encode (`apps/web/src/features/diagnosis/lib/resize-photo.ts`); the api and ai-engine pass bytes through unchanged, so never bypass `resizePhoto`, and stripping on the server is a later hardening step. We send no user id, IP, location or free text with the photos. Check each vendor's data-use and retention settings and record them. Create `docs/privacy/sub-processors.md` (it does not exist yet) with the first PR that adds a vendor: Kindwise (Plant.id), Pl@ntNet, Anthropic, hosting, and later any error or tracing tool with exactly what it receives (never photos).

## Keep photo bytes and PII out of logs, traces and errors

**Why:** A base64 photo in a log line is a copy of the user's photo in a system with long retention and wide access.

```ts
// ❌ log.info({ body }, "diagnose")
// ✅ apps/api/src/features/diagnoses/routes.ts: count and total bytes only
c.var.log.info({ photos: images.length, bytes: images.reduce((n, f) => n + f.size, 0) }, "diagnose");
```

```python
# ✅ apps/ai-engine/src/ai_engine/clients/claude.py: counts and cost only
log.info("llm.usage", model=model, input_tokens=usage.input_tokens, output_tokens=usage.output_tokens, cost_usd=cost)
```

Rules: log photo count and size at most; never log prompts, image blocks, model answers or vendor request/response bodies; vendor errors carry status and vendor name only (`SpecialistError("PlantNet responded 500")`), never the URL, which holds the PlantNet key; `httpx` exceptions are caught in `_attempt` and turned into a safe `reason`. There is no redaction processor in the ai-engine yet; until there is one, the rule is simply never to pass request bodies to a log call.

## Keep photos in memory only, and set retention for the rest

**Why:** "We keep it as long as needed" fails an audit; not storing photos at all is the simplest control.

| Data | Retention | Enforced by |
|---|---|---|
| photos | not stored by us; in memory for the request only | no disk or bucket writes anywhere in the code |
| photos at vendors | per each vendor's terms and settings | recorded in `docs/privacy/sub-processors.md` (to create) |
| JSON logs (no photo data) | set on the hosting log platform | platform retention setting |
| diagnosis results | not stored in v1; the browser drops them on refresh | no database |

When accounts and saved scans arrive (phase 3), retention, export and deletion return as rules here, with a scheduled delete job and a test.

## Sources
- https://genai.owasp.org/llmrisk/llm01-prompt-injection/
- https://www.hackerone.com/blog/owasp-top-10-llms-2025-how-genai-risks-are-evolving
- https://www.structlog.org/en/stable/processors.html
