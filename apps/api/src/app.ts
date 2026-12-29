import { HTTPException } from "hono/http-exception";
import { bodyLimit } from "hono/body-limit";
import { except } from "hono/combine";
import { cors } from "hono/cors";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import { Scalar } from "@scalar/hono-api-reference";
import type { AiEngine } from "./clients/ai-engine.js";
import type { Env } from "./env.js";
import { diagnosisRoutes } from "./features/diagnoses/routes.js";
import { healthRoutes } from "./features/health/routes.js";
import { requestLogger } from "./http/logger.js";
import { DomainError, problem } from "./http/problem.js";
import { createRouter } from "./http/router.js";

export const openApiInfo = { title: "PlantSense API", version: "1.0.0" };

export interface AppDeps {
  env: Pick<Env, "NODE_ENV" | "WEB_ORIGINS"> &
    Partial<Pick<Env, "GIT_SHA" | "TRUSTED_IP_HEADER" | "COUNTRY_HEADER">>;
  aiEngine: AiEngine;
  // Claims one of today's checks, false when none are left; no limit when unset
  takeDailyCheck?: () => Promise<boolean>;
}

// Feature route modules receive the deps they need from here
export function createApp(deps: AppDeps) {
  const { env, ...diagnosisDeps } = deps;
  const app = createRouter();

  app.use("*", requestId());
  app.use("*", requestLogger);
  app.use("*", secureHeaders());
  app.use("*", cors({ origin: env.WEB_ORIGINS }));
  // Photo uploads set their own, larger limit
  app.use("*", except("/v1/diagnoses", bodyLimit({ maxSize: 100 * 1024 })));

  app.route("/health", healthRoutes(env.GIT_SHA ?? "dev"));
  app.route(
    "/v1/diagnoses",
    diagnosisRoutes({
      ...diagnosisDeps,
      trustedIpHeader: env.TRUSTED_IP_HEADER,
      countryHeader: env.COUNTRY_HEADER,
    }),
  );

  // Public docs widen the attack surface (OWASP API9); the spec is committed instead
  if (env.NODE_ENV !== "production") {
    app.doc31("/openapi.json", { openapi: "3.1.0", info: openApiInfo });
    app.get("/docs", Scalar({ url: "/openapi.json" }));
  }

  app.notFound((c) => problem(c, 404, "not_found", "Route not found"));
  app.onError((err, c) => {
    if (err instanceof DomainError) return problem(c, err.status, err.code, err.message);
    if (err instanceof HTTPException) return problem(c, err.status, "http_error", err.message);
    c.var.log.error({ err }, "unhandled");
    return problem(c, 500, "internal", "Internal Server Error");
  });

  return app;
}

export type App = ReturnType<typeof createApp>;
