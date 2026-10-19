# Test strategy: pyramid, ATOM layers, data, flakiness

How much of each test kind we write, where it lives, and the rules that keep the suite fast and trusted.
Versions in use: Vitest 5.0.x, pytest 9.1.x, pytest-asyncio 1.4.x. Playwright is phase 2; the eval harness exists and runs by hand, its CI gate is next.

## Follow the pyramid for this repo

**Why:** Fast tests catch most bugs; slow tests are kept for the one flow that matters: photo in, diagnosis out.

| Layer | Tool | Share | Runs on |
|---|---|---|---|
| Unit (atoms, domain functions, core helpers, contract schemas) | Vitest, pytest | most | every PR (`--affected`) and main |
| Integration (organisms, routes, the ai-engine client, vendor clients, the diagnose job with fakes) | Vitest + RTL, `app.request`, pytest + `ASGITransport`/`MockTransport` | some | every PR and main |
| Contract (OpenAPI, diagnosis-contract) | codegen drift check + Vitest + pytest | small, always on | every PR and main |
| E2E (photo upload → result, error states) | Playwright, ai-engine faked | critical paths only | phase 2 |
| Diagnosis evals | `apps/ai-engine/evals` (recorded vendors, real model, deterministic scores; judge next) | golden set (9 cases) | by hand on prompt/model/contract change; CI gate next |

```text
❌ 20 Playwright specs that each check one button's label
✅ the label is a unit test on the atom; one E2E spec covers pick photos → check → result
```

There is no database in v1, so there are no repository tests and no Testcontainers; they arrive with accounts and scan history (phase 3).

## Mirror the atomic layers in tests

**Why:** Each layer has one job, so each layer gets the cheapest test that proves that job.

| Code layer | Test |
|---|---|
| `packages/ui` atoms (Button, Badge, Spinner) | RTL + user-event, `*.test.tsx` next to the atom |
| `apps/web` feature molecules (PhotoThumb, IssueItem) | RTL by role |
| `apps/web` organisms (PhotoPicker, DiagnosisResult, DiagnoseScreen) | RTL + user-event; stub `fetch` for DiagnoseScreen |
| `apps/web` lib (`fitWithin` in `resize-photo.ts`) | pure Vitest unit |
| page (`apps/web/src/app/page.tsx`) | Playwright E2E (phase 2) |
| api domain (`sniffPhotoType`, `createWindowLimiter`) | pure Vitest unit |
| api routes + service (`routes.ts`, `createDiagnosis`) | `app.request` on `createApp({ env, aiEngine })` with a fake `AiEngine` |
| api ai-engine client | Vitest with `vi.spyOn(globalThis, "fetch")` |
| ai-engine core (`wrap_untrusted`, `token_matches`, `llm_cost_usd`) | pytest unit |
| ai-engine clients, job, routes | `httpx.MockTransport`, fake async callables, `ASGITransport` + `dependency_overrides` |
| ai-engine diagnosis quality | golden photo evals (`pnpm --filter @repo/ai-engine eval`); judge next |

```ts
// ❌ testing a domain rule only through the whole route
const res = await app.request("/v1/diagnoses", { method: "POST", body: formWithSvg });
// ✅ test the rule where it lives (the route test covers the 415 mapping once)
expect(sniffPhotoType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
```

## Ship every change with its tests in the same commit

**Why:** A commit that is green only after a later "add tests" commit is not atomic and cannot be reverted safely.

```text
❌ feat(ui): add Badge atom
   test(ui): add Badge tests
✅ feat(ui): add Badge atom with RTL tests
✅ fix(diagnoses): reject an SVG named .jpg (route test reproduces the bug)
```

## Build test data with factories, not shared fixtures

**Why:** Shared mutable fixtures couple tests together; small factory functions give each test only what it needs.

```ts
// apps/api/src/test/fixtures.ts: factories return a fresh value per call
export const jpeg = (name = "leaf.jpg", bytes: Uint8Array = JPEG_BYTES) =>
  new File([bytes], name, { type: "image/jpeg" });
// ❌ one exported diagnosis object that tests mutate
// ✅ { ...diagnoseResponse().diagnosis, health: "uncertain" }
```

```python
# apps/ai-engine/tests/factories.py builds the generated diagnosis_contract models
from tests.factories import diagnosis, plant_id_evidence
```

Test images and payloads:
- Unit tests use a few magic bytes in code (`JPEG_BYTES` in the api, `JPEG` in `apps/ai-engine/tests/conftest.py`); vendors are mocked, so no real image is needed.
- Recorded vendor payloads (`apps/ai-engine/tests/fixtures/plant_id_response.json`, `plantnet_response.json`, `perenual_species_list.json`, `perenual_details.json`) are the one shared-fixture exception: read-only, real shapes, never recorded from user photos.
- Real photos appear only in the eval set: openly licensed, registered with url and sha256 in `apps/ai-engine/evals/photos.yaml`, downloaded to `test-data/eval/` and never committed; never people, faces, house numbers or real GPS of a home.

## Quarantine flaky tests within one day

**Why:** A suite people re-run "until green" stops catching bugs.

Policy:
1. A test that fails then passes on a re-run is flaky. CI does not retry tests; report it when you see it.
2. Within one working day: fix it, or skip it with an issue and an owner.
3. Skipped tests are deleted after 14 days unfixed.
4. Never fix flakiness with a sleep. The jsdom configs raise `testTimeout` to 15 s because user-event slows down under parallel turbo builds; that is a timeout, not a sleep.

```ts
// ❌
await new Promise((r) => setTimeout(r, 2000));
// ✅ findBy* retries until the element appears
expect(await screen.findByRole("alert")).toHaveTextContent(/try again later/i);
// ✅ skip with an owner and issue
it.skip("shows the result after a retry — #41 @indra", async () => {});
```

## Keep CI gates in this order

**Why:** Cheap checks fail fast and save runner minutes; one required check keeps branch protection simple.

```yaml
# .github/workflows/ci.yml (jobs, simplified)
jobs:
  verify:     # frozen install, turbo boundaries, format:check, turbo run lint typecheck test build (--affected on PRs)
  contracts:  # codegen for api-client + diagnosis-contract, fail on git status changes, uv lock --check
  secrets:    # gitleaks CLI (pinned, sha256-checked) over the full history, --redact
  ci-ok:      # needs all three, if: always(); the one required check
  # phase 2: e2e (Playwright against a fake ai-engine)
  # next: evals (only when prompts, jobs, the model clients, evals/ or diagnosis-contract change; needs a Groq key or paid quota as a secret)
```

Rules:
- Only test what changed: `--affected` on PRs and merge groups, everything on push to `main`.
- ai-engine `lint` includes `lint-imports` and `typecheck` is pyright strict; both run inside `verify`.
- No coverage gate today; if one is added, block only on drops in `packages/*` and api/ai-engine domain code.

## Sources
- https://vitest.dev/guide/migration
- https://pytest-asyncio.readthedocs.io/en/latest/reference/changelog.html
