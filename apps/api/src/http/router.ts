import { OpenAPIHono } from "@hono/zod-openapi";
import type { AppEnv } from "./env.js";
import { problem } from "./problem.js";

// Every sub-app comes from here so validation errors share one 422 shape
export const createRouter = () =>
  new OpenAPIHono<AppEnv>({
    defaultHook: (result, c) => {
      if (!result.success) {
        const errors = result.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        }));
        return problem(c, 422, "validation_failed", "Invalid request", errors);
      }
    },
  });
