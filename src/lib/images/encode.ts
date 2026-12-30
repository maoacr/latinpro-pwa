/*
 * Encodes a canvas for upload (ADR-0014): WebP, or JPEG in a browser that cannot encode
 * WebP (toBlob answers PNG there). Encoding keeps only the pixels, so EXIF and GPS
 * metadata of the original file are dropped.
 */

const QUALITY = 0.82;

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

export async function encodeCanvas(canvas: HTMLCanvasElement): Promise<Blob> {
  const webp = await encode(canvas, "image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await encode(canvas, "image/jpeg");
  if (!jpeg) throw new Error("canvas: encoding failed");
  return jpeg;
}
