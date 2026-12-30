/*
 * Geometry of the profile photo crop (brief §3.2 "circular crop"): a square of the
 * original image chosen by zoom and position, drawn as a PHOTO_SIZE square and shown in a
 * circle. Positions go from 0 (left, top) to 1 (right, bottom) of the space left.
 */

/** Side in pixels of the saved photo. */
export const PHOTO_SIZE = 512;

export const MAX_ZOOM = 4;

export type Crop = { zoom: number; x: number; y: number };
export type Size = { width: number; height: number };

export const CENTERED: Crop = { zoom: 1, x: 0.5, y: 0.5 };

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Square of the original image, in its own pixels. */
export function cropArea({ width, height }: Size, { zoom, x, y }: Crop) {
  const side = Math.min(width, height) / clamp(zoom, 1, MAX_ZOOM);
  return { left: (width - side) * clamp(x, 0, 1), top: (height - side) * clamp(y, 0, 1), side };
}

/** Whether there is anything to move on each axis. */
export function canMove(size: Size, crop: Crop) {
  const { side } = cropArea(size, crop);
  return { x: size.width - side >= 1, y: size.height - side >= 1 };
}

/** Moves the image by a drag of dx, dy over a preview of `previewSize` pixels. */
export function dragCrop(size: Size, crop: Crop, dx: number, dy: number, previewSize: number): Crop {
  const { left, top, side } = cropArea(size, crop);
  const scale = side / previewSize;
  const position = (start: number, space: number, delta: number) =>
    space > 0 ? clamp((start - delta * scale) / space, 0, 1) : 0.5;
  return {
    zoom: crop.zoom,
    x: position(left, size.width - side, dx),
    y: position(top, size.height - side, dy),
  };
}
