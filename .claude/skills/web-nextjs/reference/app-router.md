# App Router, rendering and caching (Next.js 16.4)

Target: `next@16.4.x`, `react@19.3.x`, Node 24, TypeScript 6.0. Turbopack is the default bundler. Cache Components is on. v1 is one route (`app/page.tsx`) with no route handlers, no Server Actions, no proxy and no server-side data fetching.

## Keep next.config.ts as the one place for framework flags and headers

**Why:** Cache Components, Partial Prefetching and the React Compiler change how every component behaves; one file makes that visible.

```ts
// apps/web/next.config.ts
import "./src/lib/env"; // fails the build when an env var is missing or invalid

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  typedRoutes: true,
  transpilePackages: ["@repo/ui"],
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};
```

Security headers live here too (see format-deploy-pwa.md).

## Keep components on the server unless they need the browser

**Why:** Server Components ship zero JS; every `"use client"` file and its imports go into the bundle.

```tsx
// ❌ the whole page is a client component because the picker is interactive
"use client";
export default function Home() { /* ... */ }

// ✅ app/page.tsx stays a Server Component; DiagnoseScreen is the client island
export default function Home() {
  return <main>...<h1>PlantSense</h1>...<DiagnoseScreen /></main>;
}
```

Use `"use client"` only for state, effects, event handlers and browser APIs (file inputs, object URLs, canvas). Pass server-rendered UI into client components as `children`.

## Do not add Server Actions or route handlers for the upload

**Why:** Photos go straight from the browser to `apps/api`; a Next hop would duplicate the api's checks and add a body limit.

```ts
// ❌ app/api/diagnoses/route.ts or a 'use server' diagnose action
// ✅ browserApi.POST("/v1/diagnoses", ...) inside useMutation (see upload-forms.md)
```

Add a route handler only for a non-React client that needs Next itself (none in v1). The business API is `apps/api`.

## Cache with `'use cache'` plus explicit `cacheLife` and `cacheTag`

**Why:** Nothing is cached by default; an explicit lifetime and tag at the call site makes invalidation predictable.

```ts
// ❌ old model, ignored or erroring under cacheComponents
export const revalidate = 3600;

// ✅ shared, non-personal server reads only
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
export async function getSharedContent() {
  "use cache";
  cacheLife("hours");
  cacheTag("content");
  return loadContent();
}
```

v1 has no server reads, so nothing uses this yet. Never cache a diagnosis: it is per photo set and personal. When cached reads arrive (later), invalidate with `revalidateTag(tag, profile)`; the one-argument `revalidateTag(tag)` is deprecated.

## Never read cookies, headers or searchParams inside a cached scope

**Why:** It throws `next-request-in-use-cache`, and may only fail under `next start`, not `next build`.

```tsx
// ❌
async function Tips() { "use cache"; const h = await headers(); }
// ✅ read outside, pass as an argument (it becomes part of the cache key)
async function TipsBlock() { return <CachedTips locale={pickLocale(await headers())} />; }
```

## Wrap request-time data in `<Suspense>` and push it down

**Why:** Anything outside Suspense that reads runtime data blocks the static shell.

```tsx
// ❌ awaiting searchParams at the top makes the whole page wait
// ✅ the shell prerenders; only the part that reads the request streams
<Suspense fallback={<Skeleton />}><Reader searchParams={searchParams} /></Suspense>
```

Client components that call `useSearchParams()` always need a Suspense boundary. `new Date()`, `Math.random()` and `crypto.randomUUID()` during prerender need `await connection()` first; in client event handlers (photo ids in `usePhotos`) they are fine.

## Await params, searchParams, cookies() and headers()

**Why:** Sync access was removed in Next.js 16.

```tsx
// ❌ export default function Page({ searchParams }) { const tab = searchParams.tab; }
// ✅ PageProps/LayoutProps are global, route-typed helpers (typedRoutes is on)
export default async function Page({ searchParams }: PageProps<"/">) {
  const { tab } = await searchParams;
}
```

## Use proxy.ts, not middleware.ts, and keep it thin

**Why:** `middleware.ts` is deprecated; `proxy.ts` is not a place for validation, rate limiting or slow fetches.

v1 has no proxy and needs none. Rate limits and upload checks live in `apps/api`.

## Put metadata in `metadata`, the manifest in `manifest.ts`

**Why:** Typed, deduped head tags; the one page is the only SEO surface in v1.

```tsx
// app/layout.tsx
export const metadata: Metadata = {
  title: "PlantSense",
  description: "Check whether your plant is healthy from a photo",
  appleWebApp: { capable: true, title: "PlantSense" },
};
```

`viewport.themeColor` comes from `color.light.page` / `color.dark.page` in `@repo/ui/tokens`. Never put a diagnosis or photo into metadata or an OG image. `sitemap.ts`, `robots.ts` and `opengraph-image.tsx` are not added yet.

## Add error boundaries when a segment can throw

**Why:** Streaming and recovery are per segment; a missing `error.tsx` bubbles to the root.

v1 has no `loading.tsx`, `error.tsx` or `global-error.tsx`: the page renders no server data, and a failed diagnosis is mutation state shown inline in `role="alert"`, not a thrown error. Add `error.tsx` (`"use client"`, with retry) and `global-error.tsx` (renders `<html>` and `<body>`) when a segment starts reading data. For in-page sections use `catchError` from `next/error` (16.3+), which does not swallow `notFound()`/`redirect()`.

## Read env vars through one validated module

**Why:** `NEXT_PUBLIC_*` values are inlined at build time; dynamic lookups are not inlined; secrets must never reach the client.

```ts
// ❌ const url = process.env[`NEXT_PUBLIC_${name}`];
// ✅ apps/web/src/lib/env.ts (t3 createEnv), imported by next.config.ts
export const env = createEnv({
  client: { NEXT_PUBLIC_API_URL: z.url() },
  experimental__runtimeEnv: { NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL },
  emptyStringAsUndefined: true,
});
```

`NEXT_PUBLIC_API_URL` is the only env var (dev `http://localhost:8890`). Client code reads it through `src/lib/public-env.ts` (no zod in the bundle). Public values are frozen at build: one build cannot be promoted across environments with different `NEXT_PUBLIC_*`. A new var goes in env.ts, public-env.ts (if public) and `.env.example`; commit `.env.example`, never `.env`.

## Sources

- https://nextjs.org/blog/next-16
- https://nextjs.org/blog/next-16-3
- https://nextjs.org/blog/next-16-4
- https://nextjs.org/docs/app/api-reference/directives/use-cache
- https://nextjs.org/docs/app/guides/migrating-to-cache-components
- https://nextjs.org/docs/app/getting-started/proxy
- https://nextjs.org/docs/app/guides/environment-variables
- https://nextjs.org/docs/app/guides/data-security
- https://env.t3.gg/docs/nextjs
