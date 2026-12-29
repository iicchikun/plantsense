---
name: web-nextjs
description: >-
  Rules for the PlantSense web app (apps/web) and the shared design system (packages/ui): Next.js 16.4 App Router with Cache Components, React 19.3 with the React Compiler, Tailwind CSS v4, shadcn/ui on Base UI, TanStack Query, photos posted from the browser straight to apps/api, mobile-first photo capture and resize, accessibility, Core Web Vitals, Vercel and PWA, plus the Atomic Design structure.
  Use when creating or editing pages, layouts, Server Components, next.config.ts, caching ('use cache', cacheLife), metadata or the manifest, the photo picker, image resize or upload, the diagnosis result screen, feature hooks, queries and mutations, tokens, atoms/molecules/organisms, component tests, or shadcn components; or when adding a dependency or an env var.
paths:
  - "apps/web/**"
  - "packages/ui/**"
---

# Web (Next.js) and packages/ui

Versions as of 2026-10-15: `next@16.4` (Cache Components on in `next.config.ts`), `react@19.3`, `tailwindcss@4.3`, shadcn base-nova components on Base UI, `@tanstack/react-query@5`, `@t3-oss/env-nextjs`, Zod 4. `apps/web` is a phone-first UI only, on port 3400: the browser resizes photos and posts them as multipart straight to `apps/api` `POST /v1/diagnoses` with `browserApi` (`@repo/api-client`) inside a TanStack `useMutation`. There are no Server Actions, no route handlers and no server-side api client. It never calls Plant.id, PlantNet or an LLM, and has no database and no auth in v1. Read the reference file for the area you are changing before writing code.

## Topics

### [App Router, rendering and caching](reference/app-router.md)
- Keep next.config.ts as the one place for framework flags and headers
- Keep components on the server unless they need the browser
- Do not add Server Actions or route handlers for the upload
- Cache with `'use cache'` plus explicit `cacheLife` and `cacheTag`
- Never read cookies, headers or searchParams inside a cached scope
- Wrap request-time data in `<Suspense>` and push it down
- Await params, searchParams, cookies() and headers()
- Use proxy.ts, not middleware.ts, and keep it thin
- Put metadata in `metadata`, the manifest in `manifest.ts`
- Add error boundaries when a segment can throw
- Read env vars through one validated module

### [Photo upload, React 19 and forms](reference/upload-forms.md)
- Post photos straight to apps/api with browserApi
- Send multipart from the mutationFn and unwrap problems
- Capture photos with a plain file input
- Preview with object URLs and revoke them
- Resize in the browser before upload
- Read context and promises with `use()`
- Let the React Compiler memoize; stop hand-writing useMemo/useCallback
- Take limits from the shared packages
- Make forms accessible by construction

### [Server state and client state](reference/client-state.md)
- Create one QueryClient per request on the server and one per browser
- Treat a diagnosis as a mutation, not a query
- Define queries once with queryOptions factories
- Keep UI state in a feature hook
- Put shareable state in the URL before reaching for a store

### [Tailwind v4, shadcn/ui, fonts and images](reference/styling-ui.md)
- Configure Tailwind in CSS, not tailwind.config.js
- Define tokens once: raw values in :root, utilities via @theme inline
- Use current utility names
- Merge classes with cn() and expose variants with cva
- Add shadcn components into packages/ui and own them
- Use Base UI primitives; do not mix libraries inside one component
- Write React 19 components: ref as a prop, data-slot, no forwardRef
- Use tw-animate-css and respect reduced motion
- Load fonts with next/font and wire them to a token
- Use plain img for photo previews
- Use one icon library from packages/ui

### [Atomic Design in packages/ui and apps/web](reference/atomic-design.md)
- Use this folder structure
- Import downward only, and never across features
- Map shadcn components by role, not by size
- Make templates slot-only and pages data-only
- Keep atoms and molecules in packages/ui free of domain words, data and app state
- Treat tokens as the sub-atomic layer
- Write a test for every atom, molecule and ui organism
- Make frontend changes atomic

### [Accessibility, performance and bundle size](reference/a11y-performance.md)
- Make every target at least 24×24 CSS px
- Keep focus visible and never hidden under sticky UI
- Give every drag interaction a single-pointer alternative
- Let primitives handle dialogs, menus and focus; do not rebuild them
- Announce diagnosis updates through live regions, politely
- Use semantic HTML and one h1 per page
- Keep help in the same place
- Protect LCP: nothing heavy above the fold
- Protect INP: keep handlers short and defer heavy work
- Prevent CLS with reserved space
- Budget and inspect the client bundle
- Measure real users, not just Lighthouse (phase 2)

### [Formatting, Vercel and PWA](reference/format-deploy-pwa.md)
- Format numbers with Intl and an explicit locale
- Deploy apps/web on Vercel as a monorepo project
- Set security headers and a CSP in one place
- Ship a web app manifest for home-screen install
- Keep the service worker small and uncached

## Never do

1. Never add a Server Action, route handler or server-side api client that forwards photos; the browser posts to `apps/api` with `browserApi`, and the api's checks (magic bytes, 4 MB per photo, body limit, 20 per hour per IP) are the real boundary.
2. Never call Plant.id, PlantNet, Perenual or an LLM (Gemini, an OpenAI-compatible host, Claude) from `apps/web`, and never import an LLM or plant-API SDK; go through `@repo/api-client` to `apps/api`.
3. Never send photos to any host other than `NEXT_PUBLIC_API_URL` (`apps/api`).
4. Never log, persist, or put in a URL photo bytes, base64 or object URLs; revoke every object URL you create.
5. Never put secrets in `NEXT_PUBLIC_*`; `NEXT_PUBLIC_API_URL` is the only env var, validated in `src/lib/env.ts` and read on the client through `src/lib/public-env.ts`.
6. Never call `cookies()`, `headers()` or read `searchParams` inside `'use cache'`, never cache a diagnosis, and never use the old `revalidate`/`dynamic`/`fetchCache` segment configs or one-argument `revalidateTag`.
7. Never create `middleware.ts`; use a thin `proxy.ts` only if needed, and never put validation or rate limiting there.
8. Never copy API data (the diagnosis result) into a store, auto-retry the diagnosis mutation, or create a module-level QueryClient on the server.
9. Never import upward in the atomic levels, across features, or from `next/*` inside `packages/ui`.
10. Never hard-code colors, spacing or radii in components; use token utilities.
11. Never add an image library for resizing, a second theming mechanism (`lib/theme.ts` sets `data-theme`; with no choice, `theme.css` follows the device) or Storybook (tests use RTL) without a decision.

## ATOM in this app

Atomic Design layout:

```
packages/ui/src/tokens/theme.css, tokens.ts                        sub-atomic
packages/ui/src/atoms/{button,badge,spinner}.tsx                   shadcn base-nova atoms
apps/web/src/features/diagnosis/molecules/{photo-thumb,issue-item}.tsx
apps/web/src/features/diagnosis/organisms/photo-picker.tsx         also evidence-sources, diagnosis-result
apps/web/src/features/diagnosis/organisms/diagnose-screen.tsx      "use client"; usePhotos + useDiagnosis
apps/web/src/app/page.tsx                                          page = route segment, owns the h1
```

Atomic changes (each one green on its own):

```
feat(ui): add --info token
feat(ui): add Input atom with tests
chore(api-client): regenerate from openapi.json
feat(web): add IssueItem molecule
feat(web): render DiagnosisResult in DiagnoseScreen
refactor(web): move PhotoThumb into packages/ui molecules (no behaviour change)
chore(web): upgrade next to 16.4.x
```

PR examples: "feat(web): photo picker with browser resize" touches only `features/diagnosis/organisms/photo-picker.tsx`, `features/diagnosis/hooks/use-photos.ts`, `features/diagnosis/lib/resize-photo*.ts` and the page; a new atom goes in an earlier PR. A Next.js upgrade is its own PR with no feature changes.
