import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";

import type { SignatureValue } from "@/lib/image-use/answer";
import { PHOTO_MESSAGES } from "@/lib/photos/photo";

import { SignaturePad } from "./signature-pad";
import { FAKE_IMAGE, drawSignature, stubCanvas, uploadSignature } from "./testing";
import { PAD_LABEL, PLACEHOLDER, UNREADABLE_FILE } from "./words";

const onChange = vi.fn();

function Pad({ initial = null, error }: { initial?: SignatureValue | null; error?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <SignaturePad
      id="pad" statement="Firmo." notice="La guardamos." container="sheet" error={error} value={value}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

let context: ReturnType<typeof stubCanvas>;
beforeEach(() => {
  onChange.mockReset();
  context = stubCanvas();
});

const canvas = () => document.querySelector("canvas")!;
const clear = () => screen.getByRole("button", { name: "Borrar" });

it("starts empty, says what the signature means and what is kept", () => {
  render(<Pad />);
  expect(screen.getByRole("group", { name: "Firma" })).toHaveAccessibleDescription("Firmo. La guardamos.");
  expect(screen.getByRole("img", { name: PAD_LABEL.empty })).toBeInTheDocument();
  expect(screen.getByText(PLACEHOLDER)).toBeInTheDocument();
  expect(clear()).toBeDisabled();
  // The page does not move while she signs.
  expect(canvas()).toHaveClass("touch-none");
});

it("the browser does not read the strokes as a gesture of the page", () => {
  render(<Pad />);
  // fireEvent answers false when the page takes the event for itself.
  expect(fireEvent.touchStart(canvas())).toBe(false);
});

it("a drawn signature is saved when the finger leaves, and is cleared to do it again", () => {
  render(<Pad />);
  drawSignature();
  expect(onChange).toHaveBeenLastCalledWith({ method: "drawn", image: FAKE_IMAGE });
  expect(screen.queryByText(PLACEHOLDER)).toBeNull();
  expect(screen.getByRole("img", { name: PAD_LABEL.signed })).toBeInTheDocument();
  fireEvent.click(clear());
  expect(onChange).toHaveBeenLastCalledWith(null);
  expect(screen.getByText(PLACEHOLDER)).toBeInTheDocument();
});

it("a tap is not a signature, and the strokes after it add to it", () => {
  render(<Pad />);
  fireEvent.pointerDown(canvas(), { pointerId: 1, isPrimary: true, button: 0, clientX: 100, clientY: 100 });
  fireEvent.pointerUp(canvas(), { pointerId: 1 });
  expect(onChange).toHaveBeenLastCalledWith({ method: "drawn", image: "" });
  drawSignature();
  expect(onChange).toHaveBeenLastCalledWith({ method: "drawn", image: FAKE_IMAGE });
});

it("leaves out a second finger and the other buttons of the mouse", () => {
  render(<Pad />);
  fireEvent.pointerDown(canvas(), { pointerId: 2, isPrimary: false, button: 0 });
  fireEvent.pointerDown(canvas(), { pointerId: 1, isPrimary: true, button: 2 });
  fireEvent.pointerUp(canvas(), { pointerId: 1 });
  expect(onChange).not.toHaveBeenCalled();
});

it("turning the phone draws the same strokes in the new size, as sharp as the screen", () => {
  render(<Pad />);
  drawSignature();
  vi.spyOn(HTMLCanvasElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLCanvasElement.prototype, "clientHeight", "get").mockReturnValue(480);
  vi.stubGlobal("devicePixelRatio", 3);
  context.moveTo.mockClear();
  act(() => void window.dispatchEvent(new Event("resize")));
  expect([canvas().width, canvas().height]).toEqual([2400, 1440]);
  // It began at a quarter of the width.
  expect(context.moveTo).toHaveBeenCalledExactlyOnceWith(600, 600);
  vi.unstubAllGlobals();
});

it("takes an image of the signature instead, on white, and clearing it lets her draw", async () => {
  render(<Pad />);
  drawSignature();
  await uploadSignature();
  expect(onChange).toHaveBeenLastCalledWith({ method: "uploaded", image: FAKE_IMAGE });
  expect(context.fillStyle).toBe("white");
  expect(document.querySelector("img")).toHaveAttribute("src", FAKE_IMAGE);
  // Drawing over the image does nothing.
  onChange.mockReset();
  drawSignature();
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.click(clear());
  expect(document.querySelector("img")).toBeNull();
  drawSignature();
  expect(onChange).toHaveBeenLastCalledWith({ method: "drawn", image: FAKE_IMAGE });
});

it("keeps what she had when the file is not an image", async () => {
  render(<Pad initial={{ method: "drawn", image: FAKE_IMAGE }} error="Falta" />);
  await uploadSignature(new File(["x"], "firma.pdf", { type: "application/pdf" }));
  expect(screen.getByRole("alert")).toHaveTextContent(PHOTO_MESSAGES.type);
  vi.mocked(createImageBitmap).mockRejectedValueOnce(new Error("decode"));
  await uploadSignature();
  expect(screen.getByRole("alert")).toHaveTextContent(UNREADABLE_FILE);
  expect(onChange).not.toHaveBeenCalled();
});
