import { beforeAll, describe, expect, it, vi } from "vitest";
import type { parseEnv as ParseEnv } from "./env.js";

const base = {
  WEB_ORIGINS: "http://localhost:3400, https://plantsense.app",
  AI_ENGINE_URL: "http://localhost:8900",
  AI_ENGINE_TOKEN: "x".repeat(32),
};

let parseEnv: typeof ParseEnv;
beforeAll(async () => {
  // env.ts parses process.env on import
  for (const [k, v] of Object.entries(base)) vi.stubEnv(k, v);
  ({ parseEnv } = await import("./env.js"));
});

describe("parseEnv", () => {
  it("splits web origins and applies defaults", () => {
    const env = parseEnv(base);
    expect(env.WEB_ORIGINS).toEqual(["http://localhost:3400", "https://plantsense.app"]);
    expect(env).toMatchObject({ PORT: 8890, GIT_SHA: "dev", AI_ENGINE_TIMEOUT_MS: 100_000 });
  });

  it("treats empty values as unset", () => {
    expect(parseEnv({ ...base, GIT_SHA: "", TRUSTED_IP_HEADER: "" }).GIT_SHA).toBe("dev");
  });

  it("reports Vercel's commit SHA unless GIT_SHA is set", () => {
    const vercel = { ...base, VERCEL_GIT_COMMIT_SHA: "abc1234", GIT_SHA: "" };
    expect(parseEnv(vercel).GIT_SHA).toBe("abc1234");
    expect(parseEnv({ ...vercel, GIT_SHA: "mine" }).GIT_SHA).toBe("mine");
  });

  it("needs the database and the client IP header in production", () => {
    const prod = { ...base, NODE_ENV: "production", TRUSTED_IP_HEADER: "x-real-ip" };
    expect(() => parseEnv(prod)).toThrow(/DATABASE_URL/);
    const env = parseEnv({ ...prod, DATABASE_URL: "postgresql://u:p@host/db" });
    expect(env.DAILY_CHECK_LIMIT).toBe(100);
  });

  it("refuses a short service token", () => {
    expect(() => parseEnv({ ...base, AI_ENGINE_TOKEN: "short" })).toThrow();
  });
});
