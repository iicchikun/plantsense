import { mkdir, writeFile } from "node:fs/promises";
import { createApp, openApiInfo } from "../src/app.js";

// The committed spec is the contract; clients are generated from it
const app = createApp({
  env: { NODE_ENV: "development", WEB_ORIGINS: ["http://localhost:3400"] },
  aiEngine: { diagnose: () => Promise.reject(new Error("not used")) },
});
const doc = app.getOpenAPI31Document({ openapi: "3.1.0", info: openApiInfo });
const out = new URL("../../../packages/api-client/openapi.json", import.meta.url);
await mkdir(new URL(".", out), { recursive: true });
await writeFile(out, JSON.stringify(doc, null, 2) + "\n");
