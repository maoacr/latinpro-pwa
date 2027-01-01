import { act, fireEvent } from "@testing-library/react";
import { vi } from "vitest";

/* Test helpers: jsdom has no layout, canvas or image decoding. */

export const FAKE_IMAGE = "data:image/webp;base64,AAAA";

/** A canvas of 400 x 240 whose image is always FAKE_IMAGE. */
export function stubCanvas() {
  const context = {
    fillStyle: "", fillRect: vi.fn(), clearRect: vi.fn(), drawImage: vi.fn(), beginPath: vi.fn(),
    moveTo: vi.fn(), lineTo: vi.fn(), quadraticCurveTo: vi.fn(), stroke: vi.fn(),
  };
  const canvas = HTMLCanvasElement.prototype;
  canvas.getContext = vi.fn(() => context) as never;
  canvas.toDataURL = vi.fn(() => FAKE_IMAGE);
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 400, 240);
  vi.spyOn(canvas, "clientWidth", "get").mockReturnValue(400);
  vi.spyOn(canvas, "clientHeight", "get").mockReturnValue(240);
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 3000, height: 1000, close: vi.fn() })));
  return context;
}

export function drawSignature() {
  const canvas = document.querySelector("canvas")!;
  const at = (clientX: number, clientY: number) => ({ pointerId: 1, isPrimary: true, button: 0, clientX, clientY });
  fireEvent.pointerDown(canvas, at(100, 100));
  fireEvent.pointerMove(canvas, at(200, 60));
  fireEvent.pointerMove(canvas, at(300, 140));
  fireEvent.pointerUp(canvas, at(300, 140));
}

export async function uploadSignature(file = new File(["x"], "firma.jpg", { type: "image/jpeg" })) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  await act(async () => void fireEvent.change(input, { target: { files: [file] } }));
}
