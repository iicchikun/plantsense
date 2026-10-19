import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";

const env = { NODE_ENV: "test" as const, WEB_ORIGINS: ["http://localhost:3400"] };
const aiEngine = { diagnose: () => Promise.reject(new Error("not used")) };
const app = createApp({ env, aiEngine });

describe("app", () => {
  it("reports health with the dev release by default", async () => {
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", service: "api", version: "dev" });
  });

  it("reports the deployed git SHA as the health version", async () => {
    const res = await createApp({ env: { ...env, GIT_SHA: "1a2b3c4" }, aiEngine }).request(
      "/health",
    );
    expect(await res.json()).toMatchObject({ version: "1a2b3c4" });
  });

  it("returns problem+json for unknown routes", async () => {
    const res = await app.request("/nope");
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toBe("application/problem+json");
    expect(await res.json()).toMatchObject({ status: 404, code: "not_found" });
  });

  it("hides the docs in production", async () => {
    const prod = createApp({ env: { ...env, NODE_ENV: "production" }, aiEngine });
    expect((await prod.request("/openapi.json")).status).toBe(404);
    expect((await app.request("/openapi.json")).status).toBe(200);
  });
});
