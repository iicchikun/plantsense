import { describe, expect, it } from "vitest";
import { createWindowLimiter } from "./rate-limit.js";

describe("createWindowLimiter", () => {
  it("blocks after max calls and resets after the window", () => {
    const limit = createWindowLimiter({ max: 2, windowMs: 1000 });
    expect(limit("u", 0).ok).toBe(true);
    expect(limit("u", 10).ok).toBe(true);
    expect(limit("u", 500)).toEqual({ ok: false, retryAfterS: 1 });
    expect(limit("other", 500).ok).toBe(true);
    expect(limit("u", 1000).ok).toBe(true);
  });
});
