import { describe, expect, it } from "vitest";

import { CENTERED, canMove, cropArea, dragCrop } from "./crop";

const landscape = { width: 4000, height: 3000 };

describe("cropArea", () => {
  it("starts with the largest centered square", () => {
    expect(cropArea(landscape, CENTERED)).toEqual({ left: 500, top: 0, side: 3000 });
    expect(cropArea({ width: 3000, height: 4000 }, CENTERED)).toEqual({ left: 0, top: 500, side: 3000 });
  });

  it("narrows the square with the zoom and never leaves the image", () => {
    expect(cropArea(landscape, { zoom: 2, x: 1, y: 1 })).toEqual({ left: 2500, top: 1500, side: 1500 });
    expect(cropArea(landscape, { zoom: 99, x: -5, y: 7 })).toEqual({ left: 0, top: 2250, side: 750 });
  });
});

describe("canMove", () => {
  it("moves only where there is image left", () => {
    expect(canMove(landscape, CENTERED)).toEqual({ x: true, y: false });
    expect(canMove(landscape, { ...CENTERED, zoom: 1.5 })).toEqual({ x: true, y: true });
    expect(canMove({ width: 500, height: 500 }, CENTERED)).toEqual({ x: false, y: false });
  });
});

describe("dragCrop", () => {
  it("follows the finger: dragging right shows what is on the left", () => {
    // 3000 image px over a 300 px preview: 10 px per dragged px; 1000 px of space.
    expect(dragCrop(landscape, CENTERED, 25, 0, 300)).toEqual({ zoom: 1, x: 0.25, y: 0.5 });
    expect(dragCrop(landscape, CENTERED, -25, 40, 300)).toEqual({ zoom: 1, x: 0.75, y: 0.5 });
  });

  it("stops at the edges", () => {
    expect(dragCrop(landscape, CENTERED, 9999, 0, 300).x).toBe(0);
    expect(dragCrop(landscape, CENTERED, -9999, 0, 300).x).toBe(1);
  });
});
