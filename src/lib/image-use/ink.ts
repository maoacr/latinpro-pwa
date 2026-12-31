/*
 * A signature drawn on the screen (ADR-0040): the strokes are kept in parts of the width of the
 * canvas, so turning the phone or changing the size of the window draws them again without losing
 * or stretching them.
 */

/** x and y in parts of the width of the canvas. */
export type InkPoint = { x: number; y: number };
export type Stroke = InkPoint[];

/** Width by height of the space to sign, the same in every size. */
export const PAD_RATIO = 5 / 3;

const LINE_WIDTH = 0.0075;
const INK = "#0B1220";

/** A signature runs at least a third of the width of the space, in all its strokes together. */
const MIN_LENGTH = 0.33;
/** And it is not a scribble on one point. */
const MIN_SIDE = 0.08;

const lengthOf = (stroke: Stroke) =>
  stroke.slice(1).reduce((total, point, i) => total + Math.hypot(point.x - stroke[i].x, point.y - stroke[i].y), 0);

/** Whether what was drawn can be a signature: not a dot, a tap or a short line by mistake. */
export function isSignature(strokes: readonly Stroke[]): boolean {
  const points = strokes.flat();
  if (!points.length) return false;
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);
  const side = Math.max(span(points.map(({ x }) => x)), span(points.map(({ y }) => y)));
  return side >= MIN_SIDE && strokes.reduce((total, stroke) => total + lengthOf(stroke), 0) >= MIN_LENGTH;
}

/** Draws the strokes over the whole canvas, whatever its size. */
export function drawStrokes(context: CanvasRenderingContext2D, width: number, strokes: readonly Stroke[]) {
  context.lineCap = "round";
  context.lineJoin = "round";
  context.lineWidth = LINE_WIDTH * width;
  context.strokeStyle = INK;
  for (const stroke of strokes) {
    const points = stroke.map(({ x, y }) => ({ x: x * width, y: y * width }));
    const [first, ...rest] = points;
    const last = points[points.length - 1];
    context.beginPath();
    context.moveTo(first.x, first.y);
    // Each point bends the line toward the middle of the next one, so it reads as handwriting.
    rest.forEach((point, i) => {
      const next = rest[i + 1];
      if (next) context.quadraticCurveTo(point.x, point.y, (point.x + next.x) / 2, (point.y + next.y) / 2);
    });
    // Also draws the dot of a stroke of one point.
    context.lineTo(last.x, last.y);
    context.stroke();
  }
}
