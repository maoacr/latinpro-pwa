import "server-only";

import { createHash } from "node:crypto";

import sharp from "sharp";

/*
 * Server check of a signature (ADR-0014 "the server validates real file type and size on every
 * upload", ADR-0040): it recognizes the image by its content, refuses the ones without anything
 * written, and rebuilds it as a small WebP on white, without metadata. The browser already does
 * the same, but a request can be made without our screen.
 */

export type CleanSignature = { bytes: Uint8Array<ArrayBuffer>; sha256: string };

const DATA_URL = /^data:image\/(?:webp|jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/;
const FORMATS = new Set(["webp", "jpeg", "png"]);

const MAX_SIDE = 1200;
/** Four times what the form makes, and far from a decompression bomb. */
const MAX_PIXELS = MAX_SIDE * MAX_SIDE * 4;

/** Size of the copy where the ink is looked for. */
const SAMPLE = 400;
/** Difference of light between the paper and the ink, from 0 to 255. */
const CONTRAST = 48;
/** At least this part of the image has ink: less is a dot. */
const MIN_INK = 0.0008;
/** And it takes this part of its width or its height. */
const MIN_SPAN = 0.08;

export const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** Whether something is written on the paper, whatever its color. */
async function hasInk(image: Buffer): Promise<boolean> {
  const { data, info } = await sharp(image)
    .resize({ width: SAMPLE, height: SAMPLE, fit: "inside", withoutEnlargement: true })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const paper = data.toSorted()[data.length >> 1];
  let ink = 0;
  const box = { left: info.width, right: -1, top: info.height, bottom: -1 };
  data.forEach((light, i) => {
    if (Math.abs(light - paper) < CONTRAST) return;
    const x = i % info.width;
    const y = Math.floor(i / info.width);
    ink += 1;
    box.left = Math.min(box.left, x);
    box.right = Math.max(box.right, x);
    box.top = Math.min(box.top, y);
    box.bottom = Math.max(box.bottom, y);
  });
  const span = Math.max((box.right - box.left) / info.width, (box.bottom - box.top) / info.height);
  return ink / data.length >= MIN_INK && span >= MIN_SPAN;
}

/** The signature ready to keep, or null when it is not an image or nothing is written on it. */
export async function cleanSignature(dataUrl: string): Promise<CleanSignature | null> {
  const base64 = DATA_URL.exec(dataUrl)?.[1];
  if (!base64) return null;
  try {
    const source = sharp(Buffer.from(base64, "base64"), { limitInputPixels: MAX_PIXELS });
    if (!FORMATS.has((await source.metadata()).format ?? "")) return null;
    const image = await source
      .rotate()
      .flatten({ background: "white" })
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
    if (!(await hasInk(image))) return null;
    const bytes = new Uint8Array(image);
    return { bytes, sha256: sha256(bytes) };
  } catch {
    // Not an image that can be read. Nothing about it goes to the logs.
    return null;
  }
}
