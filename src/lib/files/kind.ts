/*
 * What a file really is, by its content (ADR-0014 "the server validates real file type and
 * size on every upload"). The name and the type a browser declares prove nothing.
 */

export const FILE_TYPES = {
  pdf: { type: "application/pdf", extension: "pdf" },
  webp: { type: "image/webp", extension: "webp" },
  jpeg: { type: "image/jpeg", extension: "jpg" },
  png: { type: "image/png", extension: "png" },
} as const;

export type FileKind = keyof typeof FILE_TYPES;

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));

/** Readers accept a PDF whose header comes after some other bytes, within the first 1024. */
const PDF_HEADER_WITHIN = 1024;

export function fileKind(bytes: Uint8Array): FileKind | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (ascii(bytes, 0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "webp";
  return ascii(bytes, 0, PDF_HEADER_WITHIN).includes("%PDF-") ? "pdf" : null;
}
