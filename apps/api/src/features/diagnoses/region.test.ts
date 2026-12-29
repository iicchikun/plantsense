import { describe, expect, it } from "vitest";
import { isFreeTierCountry } from "./region.js";

describe("isFreeTierCountry", () => {
  it.each(["ID", "SG", "JP", "US", "TR"])("allows %s", (c) => {
    expect(isFreeTierCountry(c)).toBe(true);
  });

  it.each(["DE", "FR", "NO", "CH", "GB", "RE"])("refuses %s", (c) => {
    expect(isFreeTierCountry(c)).toBe(false);
  });

  it.each([undefined, "", "de", "Indonesia"])("refuses an unknown country (%s)", (c) => {
    expect(isFreeTierCountry(c)).toBe(false);
  });
});
