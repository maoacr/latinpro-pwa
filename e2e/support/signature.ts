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

/** Signs with the mouse, as somebody would. */
export async function drawSignature(page: Page) {
  const pad = page.getByRole("img", { name: /^Espacio para firmar/ });
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  const at = (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
  await page.mouse.move(...at(0.2, 0.6));
  await page.mouse.down();
  for (const [x, y] of [[0.3, 0.25], [0.4, 0.7], [0.5, 0.35], [0.6, 0.65], [0.8, 0.45]]) {
    await page.mouse.move(...at(x, y), { steps: 6 });
  }
  await page.mouse.up();
  await expect(page.getByRole("img", { name: "Tu firma" })).toBeVisible();
}
