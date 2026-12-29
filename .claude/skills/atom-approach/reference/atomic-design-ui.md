# Atomic Design for UI

Brad Frost's levels are a mental model, not a build order: tokens → atoms → molecules → organisms → templates → pages. Frost calls it "not rigid dogma". Use the levels to decide where code lives and what it may depend on, not to win naming debates.

## Put every raw value in tokens, never in components

**Why:** Tokens are the sub-atomic layer; theming and dark mode read from one source.

Semantic tokens live in `packages/ui/src/tokens/tokens.ts` (`color.light`, `color.dark`, `radius`) and are mirrored as CSS variables in `theme.css`; change both in the same commit. Dark mode is the `prefers-color-scheme` media query, not a class toggle. Components use the generated utilities only.

```css
/* packages/ui/src/tokens/theme.css */
:root { --primary: #206d7c; --radius: 14px; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --page: #121212; } }

@theme inline {
  --color-primary: var(--primary);   /* generates bg-primary, text-primary */
  --radius-lg: var(--radius);
}
```

```tsx
// ❌ raw or arbitrary value in a component
<button className="bg-[#206d7c] rounded-[14px]">Check my plant</button>
// ✅ semantic token utilities
<button className="bg-primary rounded-lg">Check my plant</button>
```

## Classify with the decision rules, not by size

**Why:** The molecule vs organism debate is the main criticism of atomic design; fixed rules end it.

Ask in order, stop at the first yes:

1. Is it a raw value (color, space, radius, font, motion)? → **token**
2. Does it wrap a single HTML element or a single shadcn/Base UI primitive, with no domain words? → **atom** in `packages/ui` (`Button`, `Badge`, `Spinner`)
3. Is it a small group of atoms with one job, no fetching and no state of its own? → **molecule** (`PhotoThumb`, `IssueItem`)
4. Does it own state, call a hook, or form a distinct page section? → **organism** (`PhotoPicker`, `DiagnosisResult`, `DiagnoseScreen`)
5. Is it a layout with slots and no real content? → **template**
6. Is it a route? → **page**

Domain words decide the package, not the level: anything that names a plant, diagnosis or issue lives in `apps/web`. Tie-breaker: if two people disagree for more than one minute, pick the lower level and move on.

## Keep packages/ui domain-free

**Why:** Domain words in `packages/ui` couple the design system to one feature and block reuse.

```tsx
// ❌ packages/ui/src/atoms/likelihood-badge.tsx imports Issue from @repo/diagnosis-contract
// ✅ generic atom in packages/ui; the feature molecule maps domain → props
<Badge variant={issue.likelihood === "high" ? "destructive" : "neutral"}>{LIKELIHOOD[issue.likelihood]}</Badge>
```

## Put molecules and organisms next to their feature

**Why:** Feature folders keep a domain's UI together; only domain-free atoms belong in the shared package.

```
packages/ui/src/{tokens,atoms,icons,lib,styles}/                   # domain-free, shared
apps/web/src/features/diagnosis/{molecules,organisms,hooks,lib}/
apps/web/src/features/diagnosis/organisms/photo-picker.tsx
apps/web/src/app/page.tsx                                          # page = route segment
```

Add `packages/ui/src/molecules` or `organisms` only when a second feature needs a domain-free one.

## Treat shadcn/ui output as atoms you own

**Why:** shadcn copies source into your repo; it is your atom layer, not a dependency.

```
❌ apps/web/src/components/ui/button.tsx   # second copy, drifts
✅ packages/ui/src/atoms/button.tsx         # base-nova source copied into packages/ui
```

Edit the generated file to use semantic tokens and export it from `atoms/index.ts`; do not wrap it in another `MyButton`.

## Keep atoms and molecules free of data fetching and app state

**Why:** Pure presentational parts are trivial to test and reuse.

```tsx
// ❌ molecule removes the photo from state itself
export function PhotoThumb({ photo }: Props) { const { remove } = usePhotos(); }
// ✅ organism owns the state, molecule gets props
export function PhotoThumb({ src, index, onRemove, disabled }: PhotoThumbProps) {}
```

## Push `"use client"` down to the leaves

**Why:** A client boundary pulls every import into the bundle; pages should stay server-rendered.

```tsx
// ❌ page.tsx marked "use client" because the screen is interactive
// ✅ page.tsx stays a Server Component and renders one client organism
export default function Home() {
  return <main><h1>PlantSense</h1><DiagnoseScreen /></main>;
}
```

Today `DiagnoseScreen` and `providers.tsx` are the only `"use client"` files. Organisms it imports become client code with it; pass server content into client components as `children`.

## Make templates layout-only, pages data-only

**Why:** Separating structure from content lets you test a template with fake data and swap content without touching layout.

v1 has one screen and no templates. Add `apps/web/src/templates/` when a second screen shares a layout:

```tsx
// apps/web/src/templates/screen-template.tsx
export function ScreenTemplate({ header, children }: Slots) {
  return <main className="mx-auto max-w-lg px-4">{header}{children}</main>;
}
```

## Write a test for every atom and every organism with logic

**Why:** A small component with a test can be changed without fear; untested shared parts break features you are not looking at.

```
packages/ui/src/atoms/badge.tsx
packages/ui/src/atoms/badge.test.tsx                                    # RTL + user-event, vitest jsdom
apps/web/src/features/diagnosis/organisms/diagnosis-result.test.tsx
```

Query by role and label, assert what the user sees and what callbacks fire. There is no Storybook; do not add one without a decision.

## Do not abstract until the third use

**Why:** Over-abstraction (props explosion, `variant="special-case-7"`) is the second big criticism of atomic design.

```tsx
// ❌ one "flexible" result with boolean props for every case
<DiagnosisResult showSources compact hideActions withPhotos ... />
// ✅ small organisms built from the same atoms
<DiagnosisResult />  <EvidenceSources />
```

Copy once, extract on the third real use. Compose with `children` and slots instead of boolean props.

## Import downward only

**Why:** A lower level that imports a higher one creates cycles and kills reuse.

```
tokens ← atoms ← molecules ← organisms ← templates ← pages
❌ apps/web/src/features/diagnosis/molecules/issue-item.tsx imports from ../organisms
❌ packages/ui imports from apps/web
```

`pnpm turbo boundaries` (CI) catches packages importing apps; the level order inside `apps/web` is enforced by review only.

## Sources

- https://atomicdesign.bradfrost.com/chapter-2/
- https://v9.bradfrost.com/blog/post/design-tokens-atomic-design-❤️/
- https://v9.bradfrost.com/links/post/making-sense-of-atomic-design-molecules-and-organisms
- https://www.futurelearn.com/info/?p=62341
- https://www.qt.io/software-insights/atomic-design-systems-why-the-labels-dont-matter
- https://trentwalton.com/2016/02/26/atomic-classification
- https://www.designsystemscollective.com/is-atomic-design-still-relevant-in-2025-d9c214788cfe
- https://blog.codepen.io/2025/06/30/chris-corner-tokens/
- https://nextjs.org/docs/app/getting-started/server-and-client-components
- https://nextjs.org/docs/app/getting-started/project-structure
- https://testing-library.com/docs/react-testing-library/intro/
