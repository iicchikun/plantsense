import type { DiagnoseResponse, EncodedPhoto } from "@repo/diagnosis-contract";
import type { AiEngine } from "../../clients/ai-engine.js";
import { DomainError } from "../../http/problem.js";
import { MAX_PHOTO_BYTES, sniffPhotoType } from "./domain.js";

async function encode(file: File): Promise<EncodedPhoto> {
  if (file.size > MAX_PHOTO_BYTES) {
    throw new DomainError(413, "photo_too_large", "Each photo must be 4 MB or smaller");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mediaType = sniffPhotoType(bytes.subarray(0, 8));
  if (!mediaType) throw new DomainError(415, "unsupported_photo", "Photos must be JPEG or PNG");
  return { media_type: mediaType, data: Buffer.from(bytes).toString("base64") };
}

// The one use case: check every photo, then ask the ai-engine
export async function createDiagnosis(
  aiEngine: AiEngine,
  files: readonly File[],
): Promise<DiagnoseResponse> {
  const images = await Promise.all(files.map(encode));
  return aiEngine.diagnose({ images });
}
