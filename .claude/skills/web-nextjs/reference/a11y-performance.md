# Accessibility, Core Web Vitals and bundle size

Targets: WCAG 2.2 AA. Core Web Vitals "good" at p75 on mobile: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1.

## Make every target at least 24×24 CSS px

**Why:** WCAG 2.2 SC 2.5.8 (AA); the "remove photo" button on a thumbnail and icon-only buttons are the usual failures.

```tsx
// ❌ <button className="size-4"><X /></button>
// ✅ the icon is small, the hit area is not (size-9 = 36 px)
<Button variant="outline" size="icon" aria-label={`Remove photo ${index + 1}`} className="size-9">
  <XIcon aria-hidden />
</Button>
```

Button sizes start at `sm` (h-9); `md`, `icon` (44 px) and `lg` (48 px) suit touch. Aim for 44×44 on new touch targets; PlantSense is phone first.

## Keep focus visible and never hidden under sticky UI

**Why:** SC 2.4.11 Focus Not Obscured (AA).

```tsx
// ❌ outline-none with no replacement
// ✅ atoms ship a visible ring
"outline-none focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:ring-offset-2"
```

The photo picker's `<label>` shows the ring with `has-focus-visible:ring-3`. v1 has no sticky UI; if you add one, set `scroll-padding` so focused items stay visible.

## Give every drag interaction a single-pointer alternative

**Why:** SC 2.5.7 Dragging Movements (AA).

v1 has no drag-and-drop or reordering. If you add a drop zone, keep the real file input; if you add reordering, add move up/down buttons.

## Let primitives handle dialogs, menus and focus; do not rebuild them

**Why:** Base UI primitives ship focus trap, Escape, `aria-*` wiring and focus return.

```tsx
// ❌ <div onClick={close} className="fixed inset-0">...</div> as a modal
// ✅ a Base UI Dialog molecule with a title (visually hidden if needed)
```

v1 uses native `<details>` for "What the specialists saw" (Plant.id, PlantNet and, when `sources.perenual` is present, the "Perenual care database" section) and has no dialogs.

## Announce diagnosis updates through live regions, politely

**Why:** A check takes 10 to 30 seconds; screen-reader users need to hear progress and the result without being interrupted.

```tsx
// ✅ features/diagnosis/organisms/diagnose-screen.tsx
<div aria-live="polite">
  {diagnosis.isPending && <p>Looking closely. This usually takes 10 to 30 seconds.</p>}
  {diagnosis.isError && <p role="alert">{diagnosis.error.message}</p>}
  {diagnosis.isSuccess && <DiagnosisResult result={diagnosis.data} />}
</div>
```

The `Spinner` atom is `role="status"` with an sr-only label ("Checking your plant"). Errors use `role="alert"` (photo read errors in `PhotoPicker` too). Announce whole sentences, once per state change.

## Use semantic HTML and one h1 per page

**Why:** Landmarks and headings are how assistive tech users scan the result.

```tsx
// ❌ <div className="text-3xl">Needs attention</div>
// ✅ app/page.tsx owns the only h1; sections use h2, issues h3/h4
<h1 className="text-2xl font-semibold">PlantSense</h1>
<h2 id="result-heading">{diagnosis.plant.common_name}</h2>
```

Use `<main>`, `<section aria-labelledby>`, `<article aria-labelledby="result-heading">`, and `<ol>` for steps. Verdict and urgency are text, not colour alone.

## Keep help in the same place

**Why:** SC 3.2.6 Consistent Help (A).

The "not a lab diagnosis" note sits at the end of `DiagnosisResult`. If a second page appears, move help into the root layout so it stays in the same place.

## Protect LCP: nothing heavy above the fold

**Why:** On `/` the LCP element is the h1 or intro text; nothing may block it.

The page is a Server Component shell with `DiagnoseScreen` as the only client island. Photo previews are local `blob:` URLs and never the LCP of the first load. If a hero image is added, use `next/image` with `loading="eager"` and `fetchPriority="high"` on that one image only.

## Protect INP: keep handlers short and defer heavy work

**Why:** INP ≤ 200 ms; picking and resizing photos are the hot paths.

```tsx
// ❌ decode and resize three 12 MP photos synchronously in onChange
// ✅ onChange hands the FileList to an async hook and returns
onAdd={(files) => void add(files)}
```

`resizePhoto` decodes with `createImageBitmap` and encodes with `OffscreenCanvas.convertToBlob`, both async. Wrap navigation updates in `startTransition`.

## Prevent CLS with reserved space

**Why:** CLS ≤ 0.1; thumbnails without dimensions and font swaps shift the layout.

```tsx
// ❌ <img src={url} alt="" /> in a grid cell with no size
// ✅ <li className="relative aspect-square ..."><img className="size-full object-cover" ... /></li>
```

## Budget and inspect the client bundle

**Why:** Every `"use client"` import ships to phones on cellular.

```tsx
// ❌ import * as Icons from "lucide-react";
// ✅ named icon imports; lazy-load heavy, interaction-only code
const PhotoViewer = dynamic(() => import("./photo-viewer"));
```

Aim for ≤ 170 KB gzipped first-load JS for `/`. Check with the Turbopack Bundle Analyzer on any PR that adds a client dependency. Do not add an image-processing library for resizing; canvas does it.

## Measure real users, not just Lighthouse (phase 2)

**Why:** Field data at p75 is what counts; lab scores miss INP.

v1 sends no analytics or web vitals. With phase 2 latency tracking, report via `useReportWebVitals` from `next/web-vitals`: metric names and values only, no photos, no URLs with data, no user identifiers.

## Sources

- https://dequeuniversity.com/resources/wcag-2.2
- https://getwcag.com/en/wcag-2-2-checklist
- https://corewebvitals.io/core-web-vitals
- https://nextjs.org/docs/app/guides/lazy-loading
- https://nextjs.org/docs/app/api-reference/functions/use-report-web-vitals
- https://nextjs.org/blog/next-16-4
