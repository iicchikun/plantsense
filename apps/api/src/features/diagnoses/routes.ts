import { createRoute, z } from "@hono/zod-openapi";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { DiagnoseResponse, MAX_PHOTOS } from "@repo/diagnosis-contract";
import { clientIp } from "../../http/client-ip.js";
import type { AppEnv } from "../../http/env.js";
import { DomainError, problem } from "../../http/problem.js";
import { jsonResponse, problemResponse } from "../../http/responses.js";
import { createRouter } from "../../http/router.js";
import { MAX_PHOTO_BYTES } from "./domain.js";
import { isFreeTierCountry } from "./region.js";
import { createWindowLimiter } from "./rate-limit.js";
import { createDiagnosis, type DiagnosisDeps } from "./service.js";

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
    429: problemResponse("Too many checks from this address, or none left today for everyone"),
    451: problemResponse("Checks aren't available in the visitor's country"),
    502: problemResponse("The diagnosis service failed"),
    503: problemResponse("The diagnosis service is unavailable"),
    504: problemResponse("The diagnosis took too long"),
  },
});

export interface DiagnosisRouteDeps extends DiagnosisDeps {
  trustedIpHeader: string | undefined;
  countryHeader: string | undefined;
}

export function diagnosisRoutes({ trustedIpHeader, countryHeader, ...deps }: DiagnosisRouteDeps) {
  const limit = createWindowLimiter({ max: 20, windowMs: 60 * 60_000 });
  const router = createRouter();
  // First, so a photo we may not check is never read
  router.use("/", async (c, next) => {
    if (countryHeader && !isFreeTierCountry(c.req.header(countryHeader))) {
      throw new DomainError(451, "region_unavailable", "Checks aren't available in your country");
    }
    await next();
  });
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
    c.var.log.info(
      { photos: images.length, bytes: images.reduce((n, f) => n + f.size, 0) },
      "diagnose",
    );
    return c.json(await createDiagnosis(deps, images), 200);
  });
}
