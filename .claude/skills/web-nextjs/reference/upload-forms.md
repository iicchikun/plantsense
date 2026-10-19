# Photo upload, React 19 and forms

Target: React 19.3 (ships with Next.js 16.4), React Compiler 1.0, TanStack Query 5, `MAX_PHOTOS` and result types from `@repo/diagnosis-contract`, `Problem` from `@repo/validators`. No react-hook-form, no Server Actions.

Upload path: browser → `apps/api` `POST /v1/diagnoses` (multipart `images`) through `browserApi` (`@repo/api-client`) inside a TanStack `useMutation` → ai-engine. Nothing passes through a Next server. The browser never calls Plant.id, PlantNet, Perenual or an LLM provider.

## Post photos straight to apps/api with browserApi

**Why:** A Next hop adds latency, body limits and a second copy of the api's checks; `apps/api` is the boundary (count, magic bytes, 4 MB per photo, body limit, 20 per hour per IP).

```ts
// ❌ a 'use server' diagnose action, a route handler, or a server-side api client forwarding photos
// ✅ apps/web/src/lib/api/browser.ts
export const browserApi = createApiClient(publicEnv.NEXT_PUBLIC_API_URL);
```

The web origin must be listed in the api's `WEB_ORIGINS` (CORS). The per-IP limit sees the user's IP because the request comes from the browser.

## Send multipart from the mutationFn and unwrap problems

**Why:** openapi-fetch returns `{ data, error, response }`; one `unwrap` turns it into data or a thrown `ApiProblem` so the mutation's error state has `status` and `code`.

```ts
// ✅ features/diagnosis/hooks/use-diagnosis.ts
async function diagnose(photos: readonly Blob[]): Promise<DiagnoseResponse> {
  const result = await browserApi.POST("/v1/diagnoses", {
    // Sent as multipart; the generated type models binary parts as strings
    body: toForm(photos) as unknown as { images: string[] },
  });
  return unwrap<DiagnoseResponse>(result);
}
export const useDiagnosis = () => useMutation({ mutationFn: diagnose });
```

`toForm` appends each resized blob as `images` with name `photo-N.jpg`. Never auto-retry: each call bills Plant.id, PlantNet and the diagnosis model and spends Perenual's daily quota. Show `error.message` (the problem `title`) in a `role="alert"` and let the user press "Check my plant" again.

## Capture photos with a plain file input

**Why:** `<input type="file">` with `accept` and `capture` opens the camera or gallery on phones with no library and no permission prompt.

```tsx
// ❌ getUserMedia camera UI, or a third-party uploader
// ✅ features/diagnosis/organisms/photo-picker.tsx: a label wraps each input
<input type="file" accept="image/jpeg,image/png" capture="environment" className="sr-only" onChange={onChange} />
<input type="file" accept="image/jpeg,image/png" multiple className="sr-only" onChange={onChange} />
```

On most phones `capture` skips the gallery, so offer both ("Take photo", "Choose"). iOS converts HEIC to JPEG when HEIC is not listed in `accept`. Enforce `MAX_PHOTOS` (3) in the picker by disabling both inputs when full. Reset `input.value = ""` after reading so the same file can be picked twice.

## Preview with object URLs and revoke them

**Why:** `URL.createObjectURL` shows a local photo without base64 in memory; every URL keeps the blob alive until revoked.

```ts
// ❌ FileReader.readAsDataURL for previews, or createObjectURL inside render
// ✅ features/diagnosis/hooks/use-photos.ts: create once on add, revoke on remove, clear and unmount
const previewUrl = URL.createObjectURL(blob);
previewUrls.current.add(previewUrl);
```

Show previews with a plain `<img>`: `next/image` adds nothing for `blob:` URLs.

## Resize in the browser before upload

**Why:** Phone photos are several MB; a 1280 px JPEG uploads fast on cellular, stays far under the api's 4 MB per photo, and the canvas re-encode drops EXIF (including GPS). The api does not re-encode or strip anything.

```ts
// ✅ features/diagnosis/lib/resize-photo.ts
export async function resizePhoto(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitWithin(bitmap.width, bitmap.height); // MAX_EDGE_PX = 1280, never upscales
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return canvas.convertToBlob({ type: "image/jpeg", quality: JPEG_QUALITY }); // 0.85
}
```

`createImageBitmap` rejects files the browser cannot decode; `usePhotos` then shows "That photo couldn't be read. Try a JPEG or PNG." Never add an image library for this.

## Read context and promises with `use()`

**Why:** `use()` reads context and promises started on the server, and suspends only where the value is needed.

```tsx
"use client";
import { use } from "react";
const value = use(SomeContext); // works after early returns, unlike useContext
```

Never create a promise inside a client render; it is recreated on every render.

## Let the React Compiler memoize; stop hand-writing useMemo/useCallback

**Why:** `reactCompiler: true` is on in next.config.ts; manual memoization adds noise and stale-dependency bugs.

```tsx
// ❌ reflexive memoization
const isFull = useMemo(() => photos.length >= MAX_PHOTOS, [photos]);
// ✅ plain code; the compiler memoizes
const isFull = photos.length >= MAX_PHOTOS;
```

Keep `useMemo` only where profiling proved it. Follow the Rules of React; the compiler skips components that break them.

## Take limits from the shared packages

**Why:** Client checks are UX; the api's checks are security. Shared constants keep them identical.

```ts
// ❌ const MAX = 3; in the picker
// ✅
import { MAX_PHOTOS } from "@repo/diagnosis-contract";
```

There is no client-side upload schema: the api validates the multipart body and returns 422 `validation_failed` with `errors[]`.

## Make forms accessible by construction

**Why:** WCAG 2.2 needs labels, error association and clear recovery.

```tsx
// ❌ an icon-only camera button with no name, error shown only in red
// ✅ visible label text wraps the input; errors are announced
<label className={buttonVariants({ variant: "outline", size: "lg" })}>
  <CameraIcon aria-hidden />Take photo<input type="file" className="sr-only" />
</label>
<p role="alert">{error}</p>
```

Each thumbnail's remove button names its photo ("Remove photo 2").

## Sources

- https://nextjs.org/docs/app/guides/data-security
- https://react.dev/blog/2026/09/09/react-19-3
- https://tanstack.com/query/latest/docs/framework/react/guides/mutations
- https://openapi-ts.dev/openapi-fetch/
- https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/capture
- https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static
- https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap
- https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas/convertToBlob
