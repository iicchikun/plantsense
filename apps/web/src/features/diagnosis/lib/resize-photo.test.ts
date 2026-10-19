import { describe, expect, it } from "vitest";
import { fitWithin } from "./resize-photo";

describe("fitWithin", () => {
  it("scales the long edge down to 1280 px and keeps the aspect ratio", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1280, height: 960 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 960, height: 1280 });
  });

  it("never scales a small photo up", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
