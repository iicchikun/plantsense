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

export interface DiagnosisDeps {
  aiEngine: AiEngine;
  takeDailyCheck?: () => Promise<boolean>;
}

// The one use case: check every photo, claim one of today's checks, then ask the ai-engine
export async function createDiagnosis(
  { aiEngine, takeDailyCheck }: DiagnosisDeps,
  files: readonly File[],
): Promise<DiagnoseResponse> {
  const images = await Promise.all(files.map(encode));
  if (takeDailyCheck && !(await takeDailyCheck())) {
    throw new DomainError(429, "daily_limit_reached", "Today's checks are used up");
  }
  return aiEngine.diagnose({ images });
}
