// @vitest-environment node
import sharp from "sharp";
import { expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { JPEG_WITH_GPS } from "@/lib/photos/fixtures";

import { cleanSignature, sha256 } from "./clean-signature";

const svg = (body: string, width = 1200, height = 720) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`));
const SIGNATURE = '<path d="M250 400 C 350 100, 450 650, 550 350 S 800 200, 950 420" fill="none" stroke="#0B1220" stroke-width="9"/>';
const url = (bytes: Buffer, type: string) => `data:image/${type};base64,${bytes.toString("base64")}`;

it("rebuilds a signature as WebP on white, with its SHA-256", async () => {
  // A transparent PNG: what is behind it must not turn black.
  const clean = await cleanSignature(url(await svg(SIGNATURE).png().toBuffer(), "png"));
  const { data, info } = await sharp(clean!.bytes).raw().toBuffer({ resolveWithObject: true });
  expect(await sharp(clean!.bytes).metadata()).toMatchObject({ format: "webp", width: 1200, height: 720 });
  expect([...data.subarray(0, 3)]).toEqual([255, 255, 255]);
  expect(info.channels).toBe(3);
  expect(clean!.sha256).toBe(sha256(clean!.bytes));
  expect(clean!.sha256).toMatch(/^[0-9a-f]{64}$/);
});

it("makes a large one smaller and leaves out its metadata", async () => {
  const photo = await svg(`<rect width="2000" height="1400" fill="#CFCBC0"/>${SIGNATURE}`, 2000, 1400)
    .withExif({ IFD0: { Make: "SecretCam" } })
    .jpeg()
    .toBuffer();
  expect(photo.toString("latin1")).toContain("SecretCam");
  const clean = await cleanSignature(url(photo, "jpeg"));
  expect(await sharp(clean!.bytes).metadata()).toMatchObject({ width: 1200, height: 840 });
  expect(Buffer.from(clean!.bytes).toString("latin1")).not.toContain("SecretCam");
});

it("refuses an empty paper, a dot, and what is not an image", async () => {
  const white = '<rect width="1200" height="720" fill="white"/>';
  const png = async (body: string) => url(await svg(body).png().toBuffer(), "png");
  const wrong = [
    await png(white),
    await png(`${white}<circle cx="600" cy="360" r="6"/>`),
    await png(`${white}<circle cx="600" cy="360" r="30"/>`),
    url(Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), "png"),
    url(Buffer.from("%PDF-1.7"), "webp"),
    `data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`,
    "https://example.com/firma.png",
    "",
    // More pixels than any signature has.
    url(await svg(SIGNATURE, 3000, 3000).png().toBuffer(), "png"),
    `data:image/jpeg;base64,${JPEG_WITH_GPS.slice(0, 200)}`,
  ];
  for (const image of wrong) expect(await cleanSignature(image)).toBeNull();
});
