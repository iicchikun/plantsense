# JS/TS unit and integration tests (web, api, packages)

Versions in use: vitest 5.0.x, @testing-library/react 16.3.x, @testing-library/user-event 14.6.x, jsdom 30, hono 4.13.x, @hono/zod-openapi 1.6.x (needs zod 4). No MSW, no supertest, no browser-mode or screenshot tests.

## Keep one Vitest config per package, run through Turbo

**Why:** Each package owns its environment (jsdom for React, Node for the api); `pnpm turbo run test` runs only what changed.

```ts
// ❌ a root vitest.config.ts with projects, or tests run outside turbo
// ✅ apps/web/vitest.config.ts (packages/ui has the same test block without the alias and env)
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "jsdom",
    testTimeout: 15_000,
    setupFiles: ["./test/setup.ts"],
    env: { NEXT_PUBLIC_API_URL: "http://api.test" },
  },
});
```

`apps/api` and `packages/diagnosis-contract` use Vitest defaults (Node, no config file). `test/setup.ts` runs RTL `cleanup` after each test. Tests are co-located `*.test.ts(x)`. Vitest 5: `clearMocks` is on by default, `vi.mock` must be top level, config lookup no longer walks parent dirs. No coverage is collected today.

## Test atoms and molecules with RTL by role

**Why:** Role queries test what users and screen readers see; there is no Storybook or screenshot suite.

```tsx
// ❌ container.querySelector(".badge")
// ✅ packages/ui/src/atoms/button.test.tsx
const onClick = vi.fn();
render(<Button onClick={onClick}>Check my plant</Button>);
await userEvent.click(screen.getByRole("button", { name: "Check my plant" }));
expect(onClick).toHaveBeenCalledOnce();
```

Every atom in `packages/ui/src/atoms/` has a test next to it (`button`, `badge`, `spinner`). Feature molecules (`PhotoThumb`, `IssueItem`) are tested the same way when they gain behaviour.

## Test organisms with user-event; stub `fetch`, not hooks

**Why:** Mocking `useDiagnosis` tests your mock; stubbing `fetch` lets `browserApi`, `unwrap` and the problem+json path run for real.

```tsx
// ❌ vi.mock("../hooks/use-diagnosis", () => ({ useDiagnosis: () => ({ data: fake }) }))
// ✅ presentational organisms render from a typed fixture (diagnosis-result.test.tsx)
render(<DiagnosisResult result={result({ is_plant: false, issues: [], actions: [] })} />);
expect(screen.getByRole("heading", { level: 2, name: "We couldn't see a plant" })).toBeTruthy();
```

```tsx
// ✅ DiagnoseScreen: stub fetch and wrap in a QueryClientProvider (no test yet)
vi.spyOn(globalThis, "fetch").mockResolvedValue(
  Response.json({ title: "Too many checks, try again later", status: 429, code: "rate_limited" }, { status: 429 }),
);
```

Cover in organisms: the picker disables both inputs at `MAX_PHOTOS`, an unreadable file shows the `role="alert"` error, removing a thumbnail, the pending state, and `DiagnosisResult` for `healthy`, `unhealthy`, `uncertain` (with retake advice), `is_plant: false`, a skipped or failed specialist, and the Perenual section (care facts, "Not used: <reason>", hidden when `perenual` is absent). `createImageBitmap` and `OffscreenCanvas` do not exist in jsdom: unit-test `fitWithin` and stub `resizePhoto` in organism tests.

## Test Hono routes with `app.request`

**Why:** It exercises routing, multipart parsing, zod validation, the rate limit and problem+json mapping without a port.

```ts
// ❌ start the server and call fetch("http://localhost:8890")
// ✅ apps/api/src/features/diagnoses/routes.test.ts
const aiEngine: AiEngine = { diagnose: (body) => { calls.push(body); return diagnose(body); } };
const app = createApp({ env, aiEngine });
const form = new FormData();
form.append("images", jpeg());
const res = await app.request("/v1/diagnoses", { method: "POST", body: form, headers: { "fly-client-ip": ip } });
expect(res.status).toBe(200);
expect(calls[0]!.images[0]).toEqual({ media_type: "image/jpeg", data: Buffer.from(JPEG_BYTES).toString("base64") });
```

Build `app` with a fake `AiEngine` object, never a live ai-engine. Factories live in `src/test/fixtures.ts` (`JPEG_BYTES`, `jpeg()`, `diagnoseResponse()`). Always add the negative twins: no photos and four photos (422 `validation_failed`), an SVG named `.jpg` with `image/jpeg` (415 `unsupported_photo`), a photo over 4 MB (413 `photo_too_large`), the 21st check in an hour from one IP (429 with `retry-after`), and a `DomainError` from the fake passed through as `application/problem+json`.

## Test the ai-engine client by stubbing `fetch`, including timeouts and errors

**Why:** `apps/api/src/clients/ai-engine.ts` is the only outbound call; it must send the service token, give up on time, and map failures to `DomainError`.

```ts
// apps/api/src/clients/ai-engine.test.ts
const aiEngine = createAiEngine({ url: "http://ai.test", token: "t".repeat(32), timeoutMs: 50 });
const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(diagnoseResponse()));
expect(await aiEngine.diagnose(body)).toEqual(diagnoseResponse());
const [url, init] = fetch.mock.calls[0]!;
expect(url).toEqual(new URL("http://ai.test/v1/diagnoses"));
expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${"t".repeat(32)}`);
```

Also: a known 422/502/503/504 `{ code, message }` passes through; any other status is 502 `diagnosis_failed` and its body is not echoed; a response failing `DiagnoseResponse.safeParse` is 502 `diagnosis_invalid`; an abort with `TimeoutError` is 504 `diagnosis_timeout`; a network error is 503 `diagnosis_unavailable`.

## Fail the build on contract drift

**Why:** web and ai-engine depend on `openapi.json` and `diagnosis-contract`; a silent change breaks a client at runtime.

```bash
# ❌ hand-edit packages/api-client/src/generated/schema.ts or diagnosis_contract/models.py
# ✅ the ci.yml contracts job
pnpm turbo run codegen --filter=@repo/api-client --filter=@repo/diagnosis-contract
test -z "$(git status --porcelain -- packages/api-client packages/diagnosis-contract)"
uv lock --check
```

`openapi.json` itself is emitted by `pnpm --filter @repo/api codegen` (`scripts/emit-openapi.ts`); run it and commit the result whenever a route changes. The contract is tested in both languages: `packages/diagnosis-contract/src/contract.test.ts` (Zod) and `py/tests/test_models.py` (generated Pydantic), each rejecting invented fields and unknown enum values.

## Sources
- https://vitest.dev/guide/migration
- https://testing-library.com/docs/queries/about#priority
- https://hono.dev/docs/guides/testing
