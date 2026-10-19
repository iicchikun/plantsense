import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { env } from "./env.js";
import { rootLogger } from "./http/logger.js";

const app = createApp({ env });

const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  rootLogger.info({ port: info.port }, "api listening");
});

// Stop accepting connections and let in-flight requests finish
function shutdown(signal: NodeJS.Signals) {
  rootLogger.info({ signal }, "api shutting down");
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(() => process.exit(0));
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
