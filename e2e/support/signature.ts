import { createHash, randomUUID } from "node:crypto";

import { type Page, expect } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import sharp from "sharp";

/* Signatures of the permission of photos and videos (ADR-0040) on the LOCAL Supabase stack. */

const BUCKET = "image-signatures";

/** A WebP of 2 x 2 pixels: the database only checks that the file is there. */
const IMAGE = Buffer.from(
  "UklGRiwAAABXRUJQVlA4TB8AAAAvB8ABAA9wBZlr6F/Bd/5DCwrSNmD8i96fiIj+h6ADAA==",
  "base64",
);

/** A signature on paper, as a photo of it. */
export const signatureImage = () =>
  sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="700"><rect width="1600" height="700" fill="#ECE8DD"/><path d="M300 420 C 460 60, 560 640, 720 320 S 1050 200, 1300 430" fill="none" stroke="#1B2A6B" stroke-width="14"/></svg>',
    ),
  )
    .png()
    .toBuffer();

/** The file that the server keeps before saving a yes. */
export async function seedSignature(client: SupabaseClient, athleteId: string): Promise<string> {
  const path = `${athleteId}/${randomUUID()}-${createHash("sha256").update(IMAGE).digest("hex")}.webp`;
  const { error } = await client.storage.from(BUCKET).upload(path, IMAGE, { contentType: "image/webp" });
  if (error) throw new Error(`image-signatures: ${error.message}`);
  return path;
}

export async function removeSignatures(client: SupabaseClient, athleteId: string) {
  const { data } = await client.storage.from(BUCKET).list(athleteId);
  if (data?.length) await client.storage.from(BUCKET).remove(data.map(({ name }) => `${athleteId}/${name}`));
}

/** Points of a signature, in parts of the space to sign. */
type Point = readonly [number, number];
const POINTS: readonly [Point, ...Point[]] = [[0.2, 0.6], [0.3, 0.25], [0.4, 0.7], [0.5, 0.35], [0.6, 0.65], [0.8, 0.45]];

/** Real touch events of the browser: it may scroll the page with them if the space lets it. */
export async function signWithFinger(page: Page) {
  const session = await page.context().newCDPSession(page);
  await page.locator("canvas").scrollIntoViewIfNeeded();
  const box = (await page.locator("canvas").boundingBox())!;
  const at = ([x, y]: readonly [number, number]) => ({ x: box.x + box.width * x, y: box.y + box.height * y });
  const send = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number }[]) =>
    session.send("Input.dispatchTouchEvent", { type, touchPoints });
  await send("touchStart", [at(POINTS[0])]);
  for (let i = 1; i < POINTS.length; i += 1) {
    const [from, to] = [at(POINTS[i - 1]), at(POINTS[i])];
    for (let step = 1; step <= 6; step += 1) {
      const part = step / 6;
      await send("touchMove", [{ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part }]);
    }
  }
  await send("touchEnd", []);
  await session.detach();
}

/** Where the ink of the canvas is, in parts of its size, and how much there is. */
export const inkOf = (page: Page) =>
  page.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
    const { width, height } = canvas;
    const { data } = canvas.getContext("2d")!.getImageData(0, 0, width, height);
    const box = { left: 1, right: 0, top: 1, bottom: 0 };
    let inked = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 128) continue;
      const pixel = (i - 3) / 4;
      const [x, y] = [(pixel % width) / width, Math.floor(pixel / width) / height];
      inked += 1;
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y);
    }
    return { ...box, pixels: width, share: inked / (width * height) };
  });

/** Signs with the mouse, as somebody would. */
export async function drawSignature(page: Page) {
  const pad = page.getByRole("img", { name: /^Espacio para firmar/ });
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  const at = (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
  const [first, ...rest] = POINTS;
  await page.mouse.move(...at(...first));
  await page.mouse.down();
  for (const point of rest) await page.mouse.move(...at(...point), { steps: 6 });
  await page.mouse.up();
  await expect(page.getByRole("img", { name: "Tu firma" })).toBeVisible();
}
