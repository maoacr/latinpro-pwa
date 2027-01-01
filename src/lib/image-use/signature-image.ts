import { canvasDataUrl } from "@/lib/images/encode";
import { fitWithin } from "@/lib/payments/athlete";

import { PAD_RATIO, type Stroke, drawStrokes } from "./ink";

/*
 * The image of a signature, made in the browser (ADR-0014, ADR-0040): always on white and small.
 * Drawing it again also leaves out the location and the other metadata of a photo.
 */

/** Longest side of the image that is saved. */
const MAX_SIDE = 1200;

function whiteCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas: 2d context unavailable");
  context.fillStyle = "white";
  context.fillRect(0, 0, width, height);
  return { canvas, context };
}

/** The same image from a phone or a computer: it does not depend on the size of the screen. */
export function drawnSignature(strokes: readonly Stroke[]): string {
  const { canvas, context } = whiteCanvas(MAX_SIDE, Math.round(MAX_SIDE / PAD_RATIO));
  drawStrokes(context, MAX_SIDE, strokes);
  return canvasDataUrl(canvas);
}

export async function uploadedSignature(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, MAX_SIDE);
    const { canvas, context } = whiteCanvas(width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    return canvasDataUrl(canvas);
  } finally {
    bitmap.close();
  }
}
