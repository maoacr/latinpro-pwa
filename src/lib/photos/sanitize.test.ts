import { describe, expect, it } from "vitest";

import {
  JPEG_WITH_GPS,
  LOSSLESS_WEBP,
  PNG,
  PROGRESSIVE_JPEG,
  WEBP_WITH_GPS,
  WIDE_JPEG,
  WIDE_WEBP,
} from "./fixtures";
import { PHOTO_MAX_BYTES } from "./photo";
import { sanitizePhoto } from "./sanitize";

const bytesOf = (base64: string) => Uint8Array.from(Buffer.from(base64, "base64"));
const asText = (bytes: Uint8Array) => Buffer.from(bytes).toString("latin1");

describe("sanitizePhoto (ADR-0014)", () => {
  it.each([
    ["JPEG", JPEG_WITH_GPS, "image/jpeg", "jpg"],
    ["WebP", WEBP_WITH_GPS, "image/webp", "webp"],
  ] as const)("removes location, camera, notes and trailing data from a %s", (_name, fixture, type, extension) => {
    const original = bytesOf(fixture);
    expect(asText(original)).toMatch(/Secret/);
    const clean = sanitizePhoto(original);
    expect(clean).toMatchObject({ type, extension });
    expect(asText(clean!.bytes)).not.toMatch(/Secret|Exif|EXIF|XMP|xmpmeta/);
  });

  it("leaves a valid WebP container: size and flags match what is left", () => {
    const { bytes } = sanitizePhoto(bytesOf(WEBP_WITH_GPS))!;
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(4, true)).toBe(bytes.length - 8);
    expect(asText(bytes.subarray(12, 16))).toBe("VP8X");
    expect(view.getUint8(20) & 0b1110).toBe(0);
  });

  it.each([
    ["progressive JPEG", PROGRESSIVE_JPEG],
    ["lossless WebP", LOSSLESS_WEBP],
  ])("keeps a %s without metadata as it is", (_name, fixture) => {
    expect(asText(sanitizePhoto(bytesOf(fixture))!.bytes)).toBe(asText(bytesOf(fixture)));
  });

  it("gives the same photo when it is cleaned twice", () => {
    const once = sanitizePhoto(bytesOf(JPEG_WITH_GPS))!.bytes;
    expect(sanitizePhoto(once)!.bytes).toEqual(once);
  });

  it.each([
    ["a PNG", bytesOf(PNG)],
    ["an HTML page", new TextEncoder().encode("<!doctype html><script>alert(1)</script>")],
    ["an empty file", new Uint8Array()],
    ["a wide WebP", bytesOf(WIDE_WEBP)],
    ["a wide JPEG", bytesOf(WIDE_JPEG)],
    ["a cut JPEG", bytesOf(PROGRESSIVE_JPEG).subarray(0, 200)],
    ["a cut WebP", bytesOf(WEBP_WITH_GPS).subarray(0, 60)],
    ["a file over the limit", new Uint8Array(PHOTO_MAX_BYTES + 1).fill(0xff)],
  ])("refuses %s", (_name, bytes) => {
    expect(sanitizePhoto(bytes)).toBeNull();
  });

  it("never throws on damaged files", () => {
    for (const fixture of [JPEG_WITH_GPS, PROGRESSIVE_JPEG, WEBP_WITH_GPS, LOSSLESS_WEBP]) {
      const original = bytesOf(fixture);
      for (let i = 0; i < original.length; i += 1) {
        const damaged = original.slice();
        damaged[i] = damaged[i] ^ 0xff;
        expect(() => sanitizePhoto(damaged)).not.toThrow();
        expect(() => sanitizePhoto(original.subarray(0, i))).not.toThrow();
      }
    }
  });
});
