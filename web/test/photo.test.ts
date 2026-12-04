import { describe, expect, it } from "vitest";
import { PHOTO_MAX_BYTES, b64Bytes, centerSquare, fitPhoto, photoSrc } from "../src/app/photo";

describe("profile photo helpers", () => {
  it("crops the largest centered square", () => {
    expect(centerSquare(400, 300)).toEqual([50, 0, 300]);
    expect(centerSquare(300, 400)).toEqual([0, 50, 300]);
    expect(centerSquare(256, 256)).toEqual([0, 0, 256]);
  });

  it("counts decoded bytes, honouring padding", () => {
    expect(b64Bytes("QUJD")).toBe(3); // "ABC"
    expect(b64Bytes("QUI=")).toBe(2); // "AB"
    expect(b64Bytes("QQ==")).toBe(1); // "A"
  });

  it("takes the highest quality that fits, or null when none does", () => {
    const big = "A".repeat(Math.ceil((PHOTO_MAX_BYTES * 4) / 3) + 100);
    expect(fitPhoto(() => `data:image/jpeg;base64,${big}`)).toBeNull();
    expect(fitPhoto((q) => `data:image/jpeg;base64,${q === 0.8 ? "QUJD" : big}`)).toBe("QUJD");
    expect(fitPhoto((q) => `data:image/jpeg;base64,${q < 0.7 ? "QUJD" : big}`)).toBe("QUJD");
  });

  it("builds an image source only when there is a photo", () => {
    expect(photoSrc(null)).toBeNull();
    expect(photoSrc(undefined)).toBeNull();
    expect(photoSrc("QUJD")).toBe("data:image/jpeg;base64,QUJD");
  });
});
