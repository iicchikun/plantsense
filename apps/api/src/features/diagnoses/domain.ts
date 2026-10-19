import type { PhotoMediaType } from "@repo/diagnosis-contract";

export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

const SIGNATURES: ReadonlyArray<{ type: PhotoMediaType; bytes: readonly number[] }> = [
  { type: "image/jpeg", bytes: [0xff, 0xd8, 0xff] },
  { type: "image/png", bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
];

// The browser's Content-Type is a claim; the first bytes are the evidence
export const sniffPhotoType = (head: Uint8Array): PhotoMediaType | null =>
  SIGNATURES.find(({ bytes }) => bytes.every((b, i) => head[i] === b))?.type ?? null;
