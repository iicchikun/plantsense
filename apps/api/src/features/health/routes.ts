import { createRoute } from "@hono/zod-openapi";
import { HealthResponse } from "@repo/validators";
import { createRouter } from "../../http/router.js";

const getHealthRoute = createRoute({
  method: "get",
  path: "/",
  tags: ["health"],
  responses: {
    200: {
      description: "Service is up",
      content: { "application/json": { schema: HealthResponse } },
    },
  },
});

// version is the deployed git SHA, so uptime checks show which release answered
export const healthRoutes = (release: string) =>
  createRouter().openapi(getHealthRoute, (c) =>
    c.json({ status: "ok" as const, service: "api", version: release }, 200),
  );
