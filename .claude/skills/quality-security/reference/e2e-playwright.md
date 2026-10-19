# E2E with Playwright (photo upload flow, a11y)

Phase 2 (see `V1_SCOPE.md`): nothing here exists yet; there is no Playwright, no `e2e/` folder and no axe. When it lands it lives in `e2e/` at the repo root and targets `apps/web` + `apps/api` + a fake ai-engine. Check current versions of `@playwright/test` and `@axe-core/playwright` then.

## Keep E2E to critical journeys

**Why:** E2E is the slowest, flakiest layer; it proves pages are wired, not that rules are right.

Covered journeys only:
1. add 1–3 photos ("Take photo" or "Choose") → thumbnails → "Check my plant" → pending state → result with verdict, issues, "What to do" and "What the specialists saw" (Plant.id, PlantNet and, when present, Perenual care facts)
2. ai-engine fails or times out → error state → retry → result
3. not a plant → the result says so and stops; "Check another plant" resets
4. over the per-IP limit (20 per hour) → "Too many checks, try again later"

```ts
// ❌ e2e/likelihood-label.spec.ts: belongs in a unit test
// ✅ e2e/diagnosis.spec.ts: one journey, many assertions on the way
```

## Fake ai-engine for E2E, never call real vendors

**Why:** Real Plant.id, PlantNet, Perenual and model calls cost money or quota, are slow and are not deterministic; their quality is covered by evals.

```ts
// playwright.config.ts
export default defineConfig({
  retries: process.env.CI ? 1 : 0,
  workers: 1, // the fake holds one scenario at a time
  use: { baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3400', trace: 'on-first-retry' },
  webServer: [
    { command: 'pnpm --filter e2e-fake-ai-engine start', port: 8900, reuseExistingServer: !process.env.CI },
    { command: 'pnpm --filter @repo/api start', port: 8890,
      env: { AI_ENGINE_URL: 'http://localhost:8900', AI_ENGINE_TOKEN: E2E_TOKEN, WEB_ORIGINS: 'http://localhost:3400' } },
    { command: 'pnpm --filter @repo/web start', port: 3400 },
  ],
  projects: [
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
});
```

The fake answers `POST /v1/diagnoses` with canned `DiagnoseResponse` files from `e2e/fixtures/diagnoses/*.json` (each one also validated against the contract), checks the bearer token, and exposes a test-only `POST /__scenario` to pick the next answer (`healthy`, `unhealthy`, `uncertain`, `not_a_plant`, `plantnet_failed`, `llm_refused`, `slow`). Trace and video artefacts contain test photos only; never use real user photos in E2E.

## Share setup through fixtures, not `beforeEach` chains

**Why:** Fixtures are lazy, typed and composable; hooks leak state between files.

```ts
// e2e/fixtures.ts
type Fixtures = { scenario: (name: string) => Promise<void>; makeAxeBuilder: () => AxeBuilder };
export const test = base.extend<Fixtures>({
  scenario: async ({ request }, use) => {
    await use(async (name) => { await request.post(`${FAKE_AI_ENGINE_URL}/__scenario`, { data: { name } }); });
    await request.post(`${FAKE_AI_ENGINE_URL}/__scenario`, { data: { name: 'healthy' } });
  },
  makeAxeBuilder: async ({ page }, use) => {
    await use(() => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']));
  },
});
```

```ts
test('unhealthy plant shows issues and next steps', async ({ page, scenario }) => {
  await scenario('unhealthy');
  await page.goto('/');
  await page.getByLabel('Choose').setInputFiles(['e2e/images/leaf-1.jpg', 'e2e/images/leaf-2.jpg']);
  await expect(page.getByRole('img', { name: 'Photo 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Check my plant' }).click();
  await expect(page.getByText('Needs attention')).toBeVisible();
  await expect(page.getByRole('region', { name: 'What to do' })).toBeVisible();
  await expect(page.getByText(/not a lab diagnosis/i)).toBeVisible();
});
```

The `/__scenario` route exists only in the fake, never in `apps/api` or `apps/web`.

## Assert upload limits in the browser before anything is sent

**Why:** The browser check is the first gate (the api re-checks); a 4th photo or an unreadable file should fail fast without a request.

```ts
test('refuses a fourth photo and a non-image without uploading', async ({ page }) => {
  let uploads = 0;
  page.on('request', (r) => { if (r.method() === 'POST' && /diagnos/.test(r.url())) uploads++; });
  await page.goto('/');
  await page.getByLabel('Choose').setInputFiles('e2e/images/not-an-image.jpg');
  await expect(page.getByRole('alert')).toContainText("That photo couldn't be read");
  // usePhotos keeps the first MAX_PHOTOS and disables both inputs
  await page.getByLabel('Choose').setInputFiles(['e2e/images/leaf-1.jpg', 'e2e/images/leaf-2.jpg', 'e2e/images/leaf-3.jpg', 'e2e/images/leaf-4.jpg']);
  await expect(page.getByText('3 of 3')).toBeVisible();
  await expect(page.getByLabel('Choose')).toBeDisabled();
  expect(uploads).toBe(0);
});
```

## Run axe on every page E2E visits

**Why:** Thumbnails, live regions and error states move focus; a11y regressions are easy to ship and hard to see.

```ts
test('result page has no a11y violations', async ({ page, scenario, makeAxeBuilder }) => {
  await scenario('uncertain');
  await submitPhotos(page, ['e2e/images/leaf-1.jpg']);
  await expect(page.getByText('Not sure yet')).toBeVisible();
  const results = await makeAxeBuilder().analyze();
  expect(results.violations).toEqual([]);
});
```

Atoms are checked by role queries in Vitest; pages get axe here. Each `exclude()` needs a linked issue.

## Use `toHaveScreenshot` only for full templates, sparingly

**Why:** Page screenshots break on any content change; most visual checks belong in review, not in CI.

```ts
// ❌ screenshot of a result page with live text and real photo thumbnails
// ✅ masked, canned scenario, one template
await expect(page).toHaveScreenshot('result-template.png', {
  mask: [page.getByRole('img')],
});
```

## Sources
- https://playwright.dev/docs/test-webserver
- https://playwright.dev/docs/accessibility-testing
- https://playwright.dev/docs/api/class-locator#locator-set-input-files
