import { describe, expect, it } from "vitest";
import { sniffPhotoType } from "./domain.js";

describe("sniffPhotoType", () => {
  it("recognises JPEG and PNG by their magic bytes", () => {
    expect(sniffPhotoType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00];
    expect(sniffPhotoType(new Uint8Array(png))).toBe("image/png");
  });

  it("rejects anything else, whatever its name or Content-Type", () => {
    expect(sniffPhotoType(new TextEncoder().encode("GIF89a"))).toBeNull();
    expect(sniffPhotoType(new TextEncoder().encode("<svg"))).toBeNull();
    expect(sniffPhotoType(new Uint8Array())).toBeNull();
  });
});
