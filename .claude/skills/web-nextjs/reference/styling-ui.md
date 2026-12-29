# Tailwind v4, shadcn/ui, fonts and images

Target: `tailwindcss@4.3.x` with `@tailwindcss/postcss`, shadcn base-nova components on **Base UI** (`@base-ui/react`), `class-variance-authority`, `tw-animate-css`, `lucide-react`, `next/font`.

## Configure Tailwind in CSS, not tailwind.config.js

**Why:** v4 is CSS-first; `@import "tailwindcss"` replaces the `@tailwind` directives and `@theme` replaces the JS theme.

```css
/* ❌ @tailwind base; @tailwind components; @tailwind utilities; + tailwind.config.js */

/* ✅ packages/ui/src/styles/globals.css */
@import "tailwindcss";
@import "tw-animate-css";
@import "../tokens/theme.css";
@source "..";
@source "../../../../apps/web/src";
```

`apps/web/src/app/layout.tsx` imports `@repo/ui/styles/globals.css`. `@source` makes classes used in both `apps/web` and `packages/ui` detected.

## Define tokens once: raw values in :root, utilities via @theme inline

**Why:** Tokens are the sub-atomic layer; `@theme inline` maps CSS variables to utilities so dark mode swaps values, not classes.

```css
/* packages/ui/src/tokens/theme.css (mirrors tokens.ts) */
:root {
  color-scheme: light dark;
  --primary: #206d7c;
  --page: #f5f8f3;
  --radius: 16px;
}
@media (prefers-color-scheme: dark) {
  :root { --primary: #4fb37a; --page: #0c120e; }
}
@theme inline {
  --color-primary: var(--primary);
  --color-page: var(--page);
  --radius-lg: var(--radius);
  --duration-base: 150ms;
  --font-sans: var(--font-sans-next), ui-sans-serif, system-ui, sans-serif;
}
```

```tsx
// ❌ <button className="bg-[#206d7c] rounded-[14px]">
// ✅
<Button>Check my plant</Button>
```

Dark mode follows the OS through `prefers-color-scheme` until the visitor uses `ThemeToggle`, which stores `light` or `dark` and sets `data-theme` on `<html>` (`apps/web/src/lib/theme.ts`; `THEME_SCRIPT` in the root layout applies it before first paint). `theme.css` therefore holds two dark blocks that must stay identical. There is no `.dark` class, no `@custom-variant dark` and no next-themes. `tokens.ts` (`palette`, `color.light`, `color.dark`, `radius`) is the platform-neutral source; change it and `theme.css` in the same commit. Verdict tones use `success`, `warning` and `destructive`. Use `@utility` for custom utilities, not `@layer utilities`.

## Use current utility names

**Why:** v4.2 deprecated `start-*`/`end-*`; v4.3 added scrollbar, zoom, and size-container utilities you should not hand-roll.

```tsx
// ❌ className="start-0 [scrollbar-width:none]"
// ✅
<div className="inset-s-0 scrollbar-none @container-size" />
```

Use `size-*` instead of `w-* h-*` pairs.

## Merge classes with cn() and expose variants with cva

**Why:** Consumers must override styles without specificity fights; variants keep atoms small.

```tsx
// packages/ui/src/atoms/button.tsx (classes shortened)
export const buttonVariants = cva("inline-flex items-center justify-center gap-2 rounded-full ...", {
  variants: {
    variant: { primary: "bg-primary text-primary-foreground hover:bg-primary-hover", outline: "...", ghost: "..." },
    size: { sm: "h-9 px-4 text-sm", md: "h-11 px-5 text-sm", lg: "h-12 px-6 text-base", icon: "size-11" },
  },
  defaultVariants: { variant: "primary", size: "md" },
});
```

Export the `*Variants` function so a `<label>` can look like a button (`buttonVariants({ variant: "outline", size: "lg" })` in the photo picker). Badge variants: `neutral`, `outline`, `success`, `warning`, `destructive`.

## Add shadcn components into packages/ui and own them

**Why:** shadcn copies source; it is atom/molecule code you edit freely, not an upstream dependency.

There is no `components.json` yet. Take the base-nova source for the component, put it in `packages/ui/src/atoms/` (or `molecules/`), switch imports to `../lib/utils` and token utilities, export it from the level's `index.ts`, and add a test, all in one commit. If you add `components.json`, run the CLI from `apps/web` with aliases pointing into `@repo/ui`, and review the diff of any re-`add`: it overwrites your edits.

## Use Base UI primitives; do not mix libraries inside one component

**Why:** Base UI's API differs from Radix (`render` instead of `asChild`, Positioner/Popup parts).

```tsx
// ❌ Radix-style asChild on a Base UI component
<DialogTrigger asChild><Button>Open</Button></DialogTrigger>
// ✅ Base UI composition uses render (Badge supports it via useRender)
<DialogTrigger render={<Button variant="ghost" />}>View photo</DialogTrigger>
```

## Write React 19 components: ref as a prop, data-slot, no forwardRef

**Why:** Current shadcn output dropped `forwardRef`; refs are plain props in React 19.

```tsx
// ❌ const Input = React.forwardRef<HTMLInputElement, Props>((p, ref) => <input ref={ref} {...p} />);
// ✅
export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input data-slot="input" className={cn("h-11 rounded-md border border-input px-3", className)} {...props} />;
}
```

## Use tw-animate-css and respect reduced motion

**Why:** `tailwindcss-animate` is deprecated; motion must be optional for vestibular-sensitive users.

```tsx
// ✅ Button scales on press only when motion is allowed
"motion-safe:active:scale-[0.98]"
```

## Load fonts with next/font and wire them to a token

**Why:** Self-hosted, zero layout shift, no request to Google at runtime.

```tsx
// apps/web/src/app/layout.tsx
const sans = Geist({ subsets: ["latin"], variable: "--font-sans-next", display: "swap" });
<html lang="en" className={sans.variable}>
```

`theme.css` maps `--font-sans` to `--font-sans-next` (Geist, for UI text) and `--font-serif` to `--font-serif-next` (Newsreader, for headings, plant names and the first step). At most two families.

## Use plain img for photo previews

**Why:** The user's photos are local `blob:` URLs that never reach an optimizer.

```tsx
// ✅ features/diagnosis/molecules/photo-thumb.tsx
{/* Local object URL; next/image cannot optimise it */}
{/* eslint-disable-next-line @next/next/no-img-element */}
<img src={src} alt={`Photo ${index + 1}`} className="size-full object-cover" />
```

Use `next/image` for any static app image (none in v1); `priority` and `domains` are deprecated in Next 16.

## Use one icon library from packages/ui

**Why:** Mixed icon sets bloat bundles and look inconsistent.

```tsx
// ❌ import { FaLeaf } from "react-icons/fa";
// ✅ lucide-react, re-exported by packages/ui
import { CameraIcon, XIcon } from "@repo/ui/icons";
```

Decorative icons get `aria-hidden`; icon-only buttons get an `aria-label`.

## Sources

- https://releases.sh/release/rel_RUZDpsNH4yYlk0rVFHHng-tailwind-css-v4-3-scrollbars-new-colors-and-more
- https://infoq.com/news/2026/04/tailwind-css-4-2-webpack
- https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default
- https://ui.shadcn.com/docs/tailwind-v4
- https://ui.shadcn.com/docs/monorepo
- https://base-ui.com/react/utils/use-render
- https://nextjs.org/docs/app/api-reference/components/font
- https://nextjs.org/blog/next-16

## Field guide look and the Color Story palette

**Why:** the palette is the product's identity, and some of its colours are only readable in certain roles.

- The eight story colours are tokens (`quiet-guilt`, `tender-boundaries`, `saltwater-resolve`, `second-sunrise`, `deep-water-prayer`, `code-canvas`, `many-tongues`, `northbound-gold`). Prefer role tokens (`primary`, `feature`, `accent`, `warning`); use story tokens directly only for icon chips and drawings.
- Dark mode is neutral matte black (`#121212` page, `#1c1c1c` cards). Never use Saltwater Resolve or Deep-Water Prayer as a dark page or card background.
- On matte black, Saltwater Resolve is 3.2:1: use it as a fill with `paper` text, never as text. Deep-Water Prayer is text on Tender, Sunrise and Gold there.
- Text on a fill needs at least 4.5:1. White on Northbound Gold or Second Sunrise fails; use Deep-Water Prayer.
- Drawings are decorative (`aria-hidden`), and motion uses `motion-safe:`.

## Mobile first, with one wide layout

**Why:** most checks happen on a phone, but a laptop should not get a phone column it has to scroll.

- Write the phone layout with no prefix, then add `lg:` (1024px and up) for two columns. Tablets keep the phone layout. Don't add a second component tree for desktop.
- Home and waiting must fit 1280×720 without scrolling. On the result, the photo and verdict are sticky on the left, and the right column starts with "Do this first" and the pet warning.
- DOM order is the phone's reading order; never reorder with CSS.
- Input differences follow the pointer, not the width: `pointer-fine:` hides "Take photo" and shows the drop hint.
