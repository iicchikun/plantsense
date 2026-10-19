# Server state (TanStack Query) and client state

Target: `@tanstack/react-query` v5. No Zustand, no nuqs, no store library in v1.

Rule of thumb: data that lives in `apps/api` is server state (TanStack Query). The diagnosis is one mutation, not a cached read. UI-only state (selected photos and their previews) lives in a feature hook with `useState`.

## Create one QueryClient per request on the server and one per browser

**Why:** A module-level client on the server leaks one user's data into another user's response.

```ts
// apps/web/src/lib/query/get-query-client.ts
let browserClient: QueryClient | undefined;

// New client per server request (no cross-user leaks), one per browser tab
export function getQueryClient() {
  if (isServer) return makeQueryClient();
  return (browserClient ??= makeQueryClient());
}
```

`makeQueryClient` is a plain `new QueryClient()`; add `staleTime` or dehydration options when the first query arrives. `app/providers.tsx` (`"use client"`) passes `getQueryClient()` to `QueryClientProvider`. Never create the client in `useState(() => new QueryClient())` inside a component that can suspend without a boundary above it.

## Treat a diagnosis as a mutation, not a query

**Why:** Each diagnosis is a costly, rate-limited POST; a query would refetch it on focus, retry it, and cache it under a key.

```ts
// ❌ re-runs the diagnosis on window focus and retries on failure
useQuery({ queryKey: ["diagnosis", photoIds], queryFn: () => diagnose(photos) });
// ✅ features/diagnosis/hooks/use-diagnosis.ts
export const useDiagnosis = () => useMutation({ mutationFn: diagnose });
```

Mutations do not retry by default; keep it that way. The result lives in the mutation (`diagnosis.data`) for the current screen; "Check another plant" calls `diagnosis.reset()`. v1 stores nothing, so a refresh starts over.

## Define queries once with queryOptions factories

**Why:** One place for keys and fetchers stops key typos and makes invalidation exact.

```ts
// ❌ inline keys scattered across components
useQuery({ queryKey: ["health"], queryFn: fetchHealth });
// ✅ features/<feature>/queries.ts
export const healthQueries = {
  all: ["health"] as const,
  status: () =>
    queryOptions({ queryKey: [...healthQueries.all, "status"], queryFn: async () => unwrap(await browserApi.GET("/health")) }),
};
```

v1 has no queries; this matters when scan history arrives (phase 3).

## Keep UI state in a feature hook

**Why:** One organism tree owns the photos; a store adds a provider and a second place for cleanup.

```ts
// ✅ features/diagnosis/hooks/use-photos.ts
const { photos, error, add, remove, clear, isFull } = usePhotos();
```

`DiagnoseScreen` calls `usePhotos()` and `useDiagnosis()` and passes props down. Reach for a store only when unrelated trees need the same client state, and then create it per provider (never module level on the server). Never copy API data (the diagnosis) into a store.

## Put shareable state in the URL before reaching for a store

**Why:** Small view state should survive refresh and the back button.

```tsx
// ✅ URL is the source of truth for small, non-personal view state
const tab = tabSchema.catch("issues").parse(useSearchParams().get("tab"));
```

Never put photos, object URLs, plant names or diagnosis data in the URL: URLs end up in history, logs and analytics. Never persist photos, object URLs or results to `localStorage`.

## Sources

- https://tanstack.com/query/latest/docs/framework/react/guides/advanced-ssr
- https://tanstack.com/query/latest/docs/framework/react/guides/mutations
- https://tanstack.com/query/latest/docs/framework/react/guides/query-options
- https://nextjs.org/docs/app/guides/data-security
