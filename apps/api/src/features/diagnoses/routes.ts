import { createRoute, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { DiagnoseResponse, MAX_PHOTOS, type EncodedPhoto } from "@repo/diagnosis-contract";
import type { AiEngine } from "../../clients/ai-engine.js";
import { clientIp } from "../../http/client-ip.js";
import type { AppEnv } from "../../http/env.js";
import { DomainError, problem } from "../../http/problem.js";
import { jsonResponse, problemResponse } from "../../http/responses.js";
import { createRouter } from "../../http/router.js";
import { MAX_PHOTO_BYTES, sniffPhotoType } from "./domain.js";
import { createWindowLimiter } from "./rate-limit.js";

const Photo = z.instanceof(File).openapi({ type: "string", format: "binary" });

// One file arrives as a File, several as an array
const DiagnosisUpload = z.object({
  images: z
    .preprocess(
      (v: unknown) => (Array.isArray(v) ? (v as unknown[]) : [v]),
      z.array(Photo).min(1).max(MAX_PHOTOS),
    )
    .openapi({ description: `1–${MAX_PHOTOS} JPEG or PNG photos of one plant, ≤4 MB each` }),
});

const postDiagnosisRoute = createRoute({
  method: "post",
  path: "/",
  tags: ["diagnoses"],
  summary: "Check a plant's health from one to three photos",
  request: {
    body: { required: true, content: { "multipart/form-data": { schema: DiagnosisUpload } } },
  },
  responses: {
    200: jsonResponse(DiagnoseResponse, "The diagnosis and what each specialist reported"),
    413: problemResponse("A photo or the whole upload is too large"),
    415: problemResponse("A file is not a JPEG or PNG"),
    422: problemResponse("Invalid upload, or the photos could not be analysed"),
    429: problemResponse("Too many checks from this address"),
    502: problemResponse("The diagnosis service failed"),
    503: problemResponse("The diagnosis service is unavailable"),
    504: problemResponse("The diagnosis took too long"),
  },
});

async function encode(file: File): Promise<EncodedPhoto> {
  if (file.size > MAX_PHOTO_BYTES) {
    throw new DomainError(413, "photo_too_large", "Each photo must be 4 MB or smaller");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mediaType = sniffPhotoType(bytes.subarray(0, 8));
  if (!mediaType) throw new DomainError(415, "unsupported_photo", "Photos must be JPEG or PNG");
  return { media_type: mediaType, data: Buffer.from(bytes).toString("base64") };
}

export interface DiagnosisRouteDeps {
  aiEngine: AiEngine;
  trustedIpHeader: string | undefined;
}

export function diagnosisRoutes({ aiEngine, trustedIpHeader }: DiagnosisRouteDeps) {
  const limit = createWindowLimiter({ max: 20, windowMs: 60 * 60_000 });
  const router = createRouter();
  router.use(
    "/",
    bodyLimit({
      maxSize: MAX_PHOTOS * MAX_PHOTO_BYTES + 64 * 1024,
      onError: (c) => problem(c, 413, "upload_too_large", "The upload is too large"),
    }),
  );
  router.use("/", async (c, next) => {
    const verdict = limit(clientIp(c as Context<AppEnv>, trustedIpHeader));
    if (!verdict.ok) {
      c.header("retry-after", String(verdict.retryAfterS));
      throw new DomainError(429, "rate_limited", "Too many checks, try again later");
    }
    await next();
  });
  return router.openapi(postDiagnosisRoute, async (c) => {
    const { images } = c.req.valid("form");
    const encoded = await Promise.all(images.map(encode));
    c.var.log.info(
      { photos: encoded.length, bytes: images.reduce((n, f) => n + f.size, 0) },
      "diagnose",
    );
    return c.json(await aiEngine.diagnose({ images: encoded }), 200);
  });
}
