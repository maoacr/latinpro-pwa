import { act, fireEvent } from "@testing-library/react";
import { vi } from "vitest";

/* Test helpers: jsdom has no image decoding, canvas or object URLs. */

export const SAVED_PHOTO = new Blob(["photo"], { type: "image/webp" });

export const drawImage = vi.fn();
export const decodeImage = vi.fn();

export function stubPhotoBrowserApis() {
  drawImage.mockReset();
  decodeImage.mockReset().mockImplementation(async () => ({ width: 4000, height: 3000, close: vi.fn() }));
  vi.stubGlobal("createImageBitmap", decodeImage);
  URL.createObjectURL = vi.fn(() => "blob:photo");
  URL.revokeObjectURL = vi.fn();
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ({ fillRect: vi.fn(), drawImage })) as never;
  HTMLCanvasElement.prototype.toBlob = vi.fn((done: BlobCallback) => done(SAVED_PHOTO));
}

/** Chooses a file in the gallery input, the first of the screen. */
export async function choosePhoto(file = new File(["x"], "foto.jpg", { type: "image/jpeg" })) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("no file input");
  await act(async () => {
    fireEvent.change(input, { target: { files: [file] } });
  });
}
