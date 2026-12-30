import { PHOTO_MAX_BYTES } from "./photo";

/*
 * Server check of an uploaded photo (ADR-0014 "the server validates real file type and
 * size on every upload"): recognizes WebP and JPEG by their content, refuses anything
 * else, and rebuilds the file with only what is needed to show it. EXIF (including the
 * location), XMP and any other metadata or trailing data are left out: the browser
 * already re-encodes the photo, but Safari writes its own EXIF block and a request can be
 * made without our screen.
 */

export type CleanPhoto = { bytes: Uint8Array<ArrayBuffer>; type: "image/webp" | "image/jpeg"; extension: "webp" | "jpg" };

/** Larger than PHOTO_SIZE on purpose, but far from a decompression bomb. */
const MAX_SIDE = 1024;

const validSide = (side: number) => side > 0 && side <= MAX_SIDE;

function join(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const joined = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    joined.set(part, offset);
    offset += part.length;
  }
  return joined;
}

const text = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...bytes.subarray(start, start + length));

/* ------------------------------------------------------------------ JPEG */

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const COMMENT = 0xfe;
/** Application segments the decoder needs: JFIF, color profile and Adobe color transform. */
const KEPT_APP_SEGMENTS = new Set([0xe0, 0xe2, 0xee]);

const isMetadata = (marker: number) =>
  marker === COMMENT || (marker >= 0xe0 && marker <= 0xef && !KEPT_APP_SEGMENTS.has(marker));

const isFrameHeader = (marker: number) =>
  marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

/** End of the compressed data that follows a scan header: the next real marker. */
function scanEnd(bytes: Uint8Array, start: number): number {
  for (let i = start; i + 1 < bytes.length; i += 1) {
    const next = bytes[i + 1];
    if (bytes[i] === 0xff && next !== 0x00 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) return i;
  }
  return -1;
}

function cleanJpeg(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts = [bytes.subarray(0, 2)];
  let sized = false;
  let offset = 2;
  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) return null;
    const marker = bytes[offset + 1];
    if (marker === EOI) {
      return sized ? join([...parts, bytes.subarray(offset, offset + 2)]) : null;
    }
    if (offset + 4 > bytes.length) return null;
    const length = view.getUint16(offset + 2);
    let end = offset + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    if (isFrameHeader(marker)) {
      if (length < 7 || !validSide(view.getUint16(offset + 5)) || !validSide(view.getUint16(offset + 7))) return null;
      sized = true;
    }
    if (marker === SOS) {
      end = scanEnd(bytes, end);
      if (end < 0) return null;
    }
    if (!isMetadata(marker)) parts.push(bytes.subarray(offset, end));
    offset = end;
  }
  return null;
}

/* ------------------------------------------------------------------ WebP */

const KEPT_CHUNKS = new Set(["VP8X", "VP8 ", "VP8L", "ALPH", "ICCP"]);
/** VP8X flags that announce the chunks left out: EXIF, XMP and animation. */
const DROPPED_FLAGS = 0x08 | 0x04 | 0x02;

function webpSize(name: string, view: DataView, start: number, length: number): [number, number] | null {
  if (name === "VP8X" && length >= 10) {
    const uint24 = (at: number) => view.getUint16(at, true) | (view.getUint8(at + 2) << 16);
    return [uint24(start + 4) + 1, uint24(start + 7) + 1];
  }
  if (name === "VP8 " && length >= 10) {
    return [view.getUint16(start + 6, true) & 0x3fff, view.getUint16(start + 8, true) & 0x3fff];
  }
  if (name === "VP8L" && length >= 5 && view.getUint8(start) === 0x2f) {
    const bits = view.getUint32(start + 1, true);
    return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
  }
  return null;
}

function cleanWebp(bytes: Uint8Array): Uint8Array<ArrayBuffer> | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fileEnd = 8 + view.getUint32(4, true);
  if (fileEnd > bytes.length) return null;
  const chunks: Uint8Array[] = [];
  let hasImage = false;
  let offset = 12;
  while (offset + 8 <= fileEnd) {
    const name = text(bytes, offset, 4);
    const length = view.getUint32(offset + 4, true);
    const start = offset + 8;
    const end = start + length + (length % 2);
    if (end > fileEnd) return null;
    if (KEPT_CHUNKS.has(name)) {
      const chunk = bytes.slice(offset, end);
      if (name === "VP8X") chunk[8] &= ~DROPPED_FLAGS;
      if (name.startsWith("VP8")) {
        const size = webpSize(name, view, start, length);
        if (!size?.every(validSide)) return null;
        hasImage ||= name !== "VP8X";
      }
      chunks.push(chunk);
    }
    offset = end;
  }
  if (!hasImage) return null;
  const file = join([bytes.subarray(0, 12), ...chunks]);
  new DataView(file.buffer).setUint32(4, file.length - 8, true);
  return file;
}

/** The photo without metadata, or null when it is not a WebP or JPEG within the limits. */
export function sanitizePhoto(bytes: Uint8Array): CleanPhoto | null {
  if (bytes.length < 20 || bytes.length > PHOTO_MAX_BYTES) return null;
  if (bytes[0] === 0xff && bytes[1] === SOI) {
    const clean = cleanJpeg(bytes);
    return clean && { bytes: clean, type: "image/jpeg", extension: "jpg" };
  }
  if (text(bytes, 0, 4) === "RIFF" && text(bytes, 8, 4) === "WEBP") {
    const clean = cleanWebp(bytes);
    return clean && { bytes: clean, type: "image/webp", extension: "webp" };
  }
  return null;
}
