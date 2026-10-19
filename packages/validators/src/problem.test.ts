import { describe, expect, it } from "vitest";
import { Problem } from "./problem.js";

describe("Problem", () => {
  it("accepts an RFC 9457 body with field errors", () => {
    const body = {
      type: "https://errors.plantsense.dev/validation_failed",
      title: "Invalid request",
      status: 422,
      code: "validation_failed",
      errors: [{ path: "images", message: "Add at least one photo" }],
    };
    expect(Problem.parse(body)).toEqual(body);
  });

  it("rejects a non-integer status", () => {
    expect(Problem.safeParse({ type: "x", title: "x", status: 4.5 }).success).toBe(false);
  });
});
