# Number formatting; Vercel deployment; PWA

## Format numbers with Intl and an explicit locale

**Why:** Server and browser defaults differ; implicit formatting causes hydration mismatches, and hand-built strings break in other locales.

```ts
// ❌ new Date(at).toLocaleString() in a component rendered on both sides
// ✅ explicit locale (v1 is English only)
new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 0 }).format(probability);
```

Display labels and `percent()` live in `features/diagnosis/lib/labels.ts`; add helpers there, not inline. Likelihood, urgency and agreement come from `@repo/diagnosis-contract` enums and are mapped to text, never re-computed. Use `Intl.PluralRules` instead of string concatenation when counts appear in sentences. Multi-language is cut from v1.

## Deploy apps/web on Vercel as a monorepo project

**Why:** Root directory, Turborepo filtering and per-environment env vars keep preview builds fast and correct.

```
Vercel project: Root Directory = apps/web, Framework = Next.js
Build: turbo build --filter=@repo/web...   # builds web and its workspace deps
Env:   NEXT_PUBLIC_API_URL set per environment before build
```

Each preview points `NEXT_PUBLIC_API_URL` at a preview or staging api, never production, and that api's `WEB_ORIGINS` must list the preview origin. Photos go from the browser to `apps/api`, so Vercel's function body limit does not apply; the api allows 3 photos of 4 MB each. No deploy workflow exists yet. Keep `next` on the latest 16.x patch: Next.js ships scheduled security releases.

## Set security headers and a CSP in one place

**Why:** The app handles user photos; clickjacking and script injection are real risks.

```ts
// apps/web/next.config.ts
const contentSecurityPolicy = [
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "Permissions-Policy", value: "camera=(self), microphone=()" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
];
```

The CSP has no `connect-src`, `img-src` or script nonce yet. When tightening it, follow the Next.js CSP guide: `connect-src 'self'` plus the `NEXT_PUBLIC_API_URL` origin, `img-src 'self' blob:` for photo previews. Never allow a plant API or LLM host (Google Gemini, Groq or another OpenAI-compatible host, Anthropic): the browser must not reach them.

## Ship a web app manifest for home-screen install

**Why:** Home-screen install needs a valid manifest and HTTPS; PlantSense is used outdoors on phones.

```ts
// apps/web/src/app/manifest.ts
return {
  name: "PlantSense",
  short_name: "PlantSense",
  start_url: "/",
  display: "standalone",
  background_color: color.light.page,
  theme_color: color.light.primary,
  icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
};
```

Colours come from `@repo/ui/tokens`, never hex literals. `app/icon.svg` is the main icon, with `app/apple-icon.png` and `public/icon-192.png` / `icon-512.png` made from the same mark; the root `metadata.appleWebApp` sets the iOS title. Do not rely on `beforeinstallprompt` (not on iOS Safari).

## Keep the service worker small and uncached

**Why:** A stale service worker pins users to an old build.

v1 has no service worker (offline mode and push are cut). If one is added, serve `/sw.js` with `Cache-Control: no-cache, no-store, must-revalidate`, start with an offline fallback page only, and never cache photos, api responses or diagnoses.

## Sources

- https://nextjs.org/docs/app/guides/progressive-web-apps
- https://nextjs.org/docs/app/guides/content-security-policy
- https://nextjs.org/docs/app/api-reference/file-conventions/metadata/manifest
- https://nextjs.org/docs/app/guides/environment-variables
- https://vercel.com/docs/monorepos/turborepo
- https://nextjs.org/blog/next-16-4
