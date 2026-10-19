import { createMiddleware } from "hono/factory";
import pino from "pino";
import type { AppEnv } from "./env.js";

export const rootLogger = pino({
  level: "info",
  redact: ["req.headers.cookie", "req.headers.authorization", "*.token"],
});

export const requestLogger = createMiddleware<AppEnv>(async (c, next) => {
  const log = rootLogger.child({ requestId: c.var.requestId });
  c.set("log", log);
  const start = performance.now();
  await next();
  log.info(
    {
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      ms: Math.round(performance.now() - start),
    },
    "request",
  );
});
