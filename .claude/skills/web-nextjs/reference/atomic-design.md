# Atomic Design in packages/ui and apps/web

Levels: tokens (sub-atomic) → atoms → molecules → organisms → templates → pages. The general rules (classification questions) live in the `atom-approach` skill; this file is the concrete web layout. Workspace scope is `@repo/*`.

## Use this folder structure

**Why:** Location tells everyone the level, the allowed imports, and where the test goes.

```
packages/ui/src/
  tokens/        theme.css (:root vars, prefers-color-scheme, @theme inline), tokens.ts (platform-neutral values)
  styles/        globals.css (tailwindcss, tw-animate-css, theme.css, @source)
  atoms/         button, badge, spinner (+ *.test.tsx), index.ts
  icons/         re-exports lucide-react
  lib/           utils.ts (cn)

apps/web/src/
  app/                       layout, page, providers, manifest.ts, icon.svg
  features/diagnosis/
    hooks/                   use-photos, use-diagnosis
    lib/                     resize-photo, labels
    molecules/               photo-thumb, issue-item
    organisms/               photo-picker, specialist-evidence, diagnosis-result, diagnose-screen
  lib/                       env.ts, public-env.ts, api/{browser,problem}.ts, query/get-query-client.ts
```

`packages/ui` has no molecules or organisms yet; add `molecules/` and `organisms/` (each with an `index.ts` and a package export) when a second feature needs a shared one. There is no `templates/` folder: `app/page.tsx` composes `DiagnoseScreen` directly. Features in v1: `diagnosis`.

## Import downward only, and never across features

**Why:** Upward or sideways imports create cycles and turn the design system into app code.

```
tokens ← atoms ← molecules ← organisms ← templates ← app (pages)
```

```ts
// ❌ packages/ui/src/atoms/badge.tsx
import { DialogContent } from "../molecules/dialog";
// ❌ apps/web/src/features/history/organisms/scan-list.tsx
import { IssueItem } from "@/features/diagnosis/molecules/issue-item";
// ✅ shared needs move down into packages/ui, or the page composes both
```

| Level | May import |
|---|---|
| tokens | nothing |
| atoms | tokens, `lib/utils`, `@base-ui/react`, icons |
| molecules | atoms, tokens, lib |
| ui organisms | molecules, atoms, lib |
| feature molecules/organisms | `@repo/ui`, own feature's files, `@repo/diagnosis-contract` (types), `@repo/validators`, `@/lib/*` |
| app/ (pages) | everything above |

Nothing lint-enforces these levels yet (`pnpm turbo boundaries` only checks package dependencies); review does. `packages/ui` never imports from `apps/*`, `@repo/api-client`, or `next/*`, so it stays testable without a Next.js runtime.

## Map shadcn components by role, not by size

**Why:** A fixed mapping ends "is this an atom?" debates.

| shadcn component | Level |
|---|---|
| Button, Input, Textarea, Label, Badge, Checkbox, Switch, Radio item, Separator, Skeleton, Kbd, Spinner | atom |
| Dialog, Sheet, Popover, Tooltip, DropdownMenu, Select, Tabs, Accordion, Card, Toast/Sonner, Progress, Form field wrappers | molecule |
| Sidebar, Navigation menu shells | ui organism (domain-free) |

## Make templates slot-only and pages data-only

**Why:** Templates are testable with fake content; pages swap content without touching layout.

```tsx
// ❌ a template that owns state or calls useDiagnosis()
// ✅ a template takes slots only
export function ResultTemplate({ verdict, issues, actions, footer }: ResultSlots) { /* layout only */ }
```

Add a template only when a second screen shares the layout.

## Keep atoms and molecules in packages/ui free of domain words, data and app state

**Why:** Domain knowledge in `packages/ui` blocks reuse and makes tests need fixtures from the contract.

```tsx
// ❌ packages/ui/src/atoms/verdict-badge.tsx taking a Diagnosis
// ✅ the atom takes a variant; the feature maps the domain
<Badge variant={HEALTH[diagnosis.health].tone}>{HEALTH[diagnosis.health].label}</Badge>
```

Domain-specific molecules (`PhotoThumb`, `IssueItem`) live in `apps/web/src/features/diagnosis/molecules/`.

## Treat tokens as the sub-atomic layer

**Why:** Every visual decision flows from tokens; a raw hex or px in a component is a bug.

```tsx
// ❌ className="text-[#222] p-[18px]"
// ✅ className="text-foreground p-4"
```

A new token is its own commit, added to `tokens.ts` and `theme.css` together, before the component that uses it.

## Write a test for every atom, molecule and ui organism

**Why:** Tests are the living catalogue and the a11y check surface; they query by role and label the way users and assistive tech find elements. There is no Storybook.

```
packages/ui/src/atoms/spinner.tsx
packages/ui/src/atoms/spinner.test.tsx
```

```tsx
// ✅ React Testing Library: roles and accessible names, never CSS classes
render(<Spinner label="Checking your plant" />);
expect(screen.getByRole("status").textContent).toBe("Checking your plant");
```

Vitest with jsdom, RTL and `@testing-library/user-event`. Feature organisms get tests for their states with fixtures typed by `@repo/diagnosis-contract` (see `diagnosis-result.test.tsx`).

## Make frontend changes atomic

**Why:** Small, single-purpose commits keep `main` green and make reverts safe.

```
❌ feat(web): new capture screen with picker, result, tokens and Button refactor

✅ feat(ui): add --info token
✅ feat(ui): add Input atom with tests
✅ feat(web): add PhotoThumb molecule
✅ feat(web): add PhotoPicker organism with browser resize
✅ feat(web): wire DiagnoseScreen to useDiagnosis
```

Each commit builds, type-checks, passes lint and tests. A token rename is: add new token → migrate usages → delete old token, three commits.

## Sources

- https://ui.shadcn.com/docs/monorepo
- https://ui.shadcn.com/docs/tailwind-v4
- https://ui.shadcn.com/docs/changelog/2026-07-base-ui-default
- https://testing-library.com/docs/queries/about#priority
- https://atomicdesign.bradfrost.com/chapter-2/
- https://nextjs.org/docs/app/getting-started/project-structure
