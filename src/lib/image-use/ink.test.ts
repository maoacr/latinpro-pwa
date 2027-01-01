import { expect, it, vi } from "vitest";

import { type Stroke, drawStrokes, isSignature } from "./ink";

const line = (from: number, to: number, y = 0.3): Stroke =>
  Array.from({ length: 11 }, (_, i) => ({ x: from + ((to - from) * i) / 10, y }));

it("a signature is more than a dot, a tap or a short line", () => {
  expect(isSignature([])).toBe(false);
  expect(isSignature([[{ x: 0.5, y: 0.3 }]])).toBe(false);
  expect(isSignature([line(0.4, 0.5)])).toBe(false);
  // A lot of ink on the same point.
  expect(isSignature([Array.from({ length: 200 }, (_, i) => ({ x: 0.5 + (i % 2) * 0.01, y: 0.3 }))])).toBe(false);
  expect(isSignature([line(0.2, 0.6)])).toBe(true);
  // Initials: short strokes that add up.
  expect(isSignature([line(0.4, 0.5), line(0.4, 0.5, 0.4), line(0.45, 0.6, 0.35)])).toBe(true);
});

it("draws the same strokes in any size, dots too", () => {
  const context = {
    beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), quadraticCurveTo: vi.fn(), stroke: vi.fn(),
  };
  const draw = (width: number, strokes: Stroke[]) =>
    drawStrokes(context as unknown as CanvasRenderingContext2D, width, strokes);
  draw(400, [[{ x: 0.25, y: 0.5 }, { x: 0.5, y: 0.5 }]]);
  draw(800, [[{ x: 0.25, y: 0.5 }]]);
  expect(context.moveTo.mock.calls).toEqual([[100, 200], [200, 400]]);
  expect(context.lineTo.mock.calls).toEqual([[200, 200], [200, 400]]);
  expect(context.stroke).toHaveBeenCalledTimes(2);
});
