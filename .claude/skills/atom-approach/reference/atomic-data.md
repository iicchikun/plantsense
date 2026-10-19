# Atomicity in data

PlantSense v1 has no database. What still applies: a retry never makes a diagnosis cost twice, network calls stay out of transactions once a DB exists (phase 3), and contracts change in safe steps.

## Never retry a whole diagnosis

**Why:** Each diagnosis spends Plant.id and PlantNet quota, 2 of Perenual's 100 free daily requests and model tokens; double taps and blind retries spend them twice.

```ts
// ❌ api retries the whole POST to ai-engine on any error or timeout
for (let i = 0; i < 3; i++) { try { return await aiEngine.diagnose(body); } catch {} }
// ✅ apps/api/src/clients/ai-engine.ts: no retry; map the failure to problem+json, the user retries
```

```python
# ❌ the model failed, so rerun the whole job (Plant.id, PlantNet and Perenual are charged again)
# ✅ only the model SDK retries its own call; with_fallback asks AIE_LLM_FALLBACK once on 429/5xx/timeout
# ✅ a failed specialist becomes SpecialistNotRun(status="failed") and the diagnosis continues
```

The web disables "Check my plant" while the mutation is pending. When scan history and the database land (phase 3), require an `Idempotency-Key` (UUID v4) on `POST /v1/diagnoses`: store key + request hash + response, return the stored response on replay, 422 if the same key comes with different params, expire keys after 24h or more.

## Keep network calls out of transactions once a DB exists

**Why:** A Plant.id, PlantNet, Perenual or model call inside a transaction holds locks for seconds and cannot be rolled back.

```ts
// ❌ db.transaction(async (tx) => { await aiEngine.diagnose(body); await scans(tx).insert(...); })
// ✅ call ai-engine first, then save the result in one short transaction
```

## Change contracts with expand / contract

**Why:** web, api and ai-engine deploy separately; during a rollout old and new code run together, so a rename or drop in one step breaks one side.

```
❌ one PR: rename `actions` → `care_steps` in diagnosis-contract, ai-engine and web
✅ PR 1 expand:   add optional `care_steps` to diagnosis-contract, run `pnpm codegen`
✅ PR 2 migrate:  ai-engine fills both; web reads `care_steps`, falls back to `actions`
✅ PR 3 contract: stop filling `actions`, remove it (only after every reader moved)
```

Same for the api's OpenAPI spec and `packages/api-client`. Additive changes (a new optional field) can ship in one step. Commit the regenerated `schema/diagnosis-contract.json`, `models.py`, `openapi.json` and `src/generated/schema.ts` with the schema change; the CI `contracts` job fails on drift.

`Diagnosis` is filled by the configured model through its JSON Schema, so keep its fields free of numeric and length constraints.

## Sources

- https://www.martinfowler.com/bliki/ParallelChange.html
- https://www.thoughtworks.com/en-au/radar/techniques/api-expand-contract
