/*
 * Browser compression of receipt images (ADR-0014): the image is drawn on a canvas within
 * MAX_IMAGE_DIMENSION and re-encoded as WebP. Re-encoding keeps only the pixels, so EXIF
 * and GPS metadata are dropped. A browser that cannot encode WebP returns PNG from
 * toBlob; JPEG is used then, which also drops the metadata. PDFs are not compressed.
 */

import { MAX_IMAGE_DIMENSION, fitWithin } from "./athlete";

const QUALITY = 0.82;

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

export async function compressImage(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const size = fitWithin(bitmap.width, bitmap.height, MAX_IMAGE_DIMENSION);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas: 2d context unavailable");
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const webp = await encode(canvas, "image/webp");
    if (webp?.type === "image/webp") return webp;
    const jpeg = await encode(canvas, "image/jpeg");
    if (!jpeg) throw new Error("canvas: encoding failed");
    return jpeg;
  } finally {
    bitmap.close();
  }
}
