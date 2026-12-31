/*
 * Browser compression of receipt images (ADR-0014): the image is drawn on a canvas within
 * MAX_IMAGE_DIMENSION and re-encoded without metadata (see encodeCanvas). The
 * server makes a PDF lighter when she submits it (receipt-lighten).
 */

import { encodeCanvas } from "@/lib/images/encode";

import { MAX_IMAGE_DIMENSION, fitWithin } from "./athlete";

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
    return await encodeCanvas(canvas);
  } finally {
    bitmap.close();
  }
}
