import "server-only";

import { inflateSync } from "node:zlib";

import {
  type PDFContext,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
} from "pdf-lib";
import sharp, { type Sharp } from "sharp";

/*
 * Light optimization of a PDF (ADR-0014). What weighs in the papers people upload is the
 * photo of each page, so only the images change: they are taken down to a size that still
 * reads and prints well, and the text, the pages and the forms stay as they are.
 *
 * Whatever is not plainly safe to rewrite stays as it came: files with a password or a
 * digital signature, which a rewrite would break, and images in color spaces or codings
 * that this does not know.
 */

/** Longest side of a page image: 200 dpi on a letter page. */
export const MAX_PAGE_IMAGE_SIDE = 2200;
export const PAGE_JPEG_QUALITY = 70;
/** Images smaller than this are logos and stamps: nothing to win. */
const MIN_IMAGE_BYTES = 40 * 1024;
/** Above this an image is not decoded: 100 megapixels, twice the largest phone camera. */
const MAX_PIXELS = 100_000_000;
/** A JPEG in place of a lossless image has to save this much: screenshots of text do not. */
const LOSSLESS_TO_JPEG = 0.5;

/** A rewrite that saves less than this is not worth touching the file of somebody. */
const WORTH_REWRITING = 0.95;

const name = (value: string) => PDFName.of(value);

function numberAt(dict: PDFDict, key: string): number | null {
  return dict.lookupMaybe(name(key), PDFNumber)?.asNumber() ?? null;
}

/** The only filter of a stream, or null when it has several or none. */
function onlyFilter(dict: PDFDict): string | null {
  const filter = dict.lookup(name("Filter"));
  if (filter instanceof PDFName) return filter.decodeText();
  if (filter instanceof PDFArray && filter.size() === 1) return filter.lookup(0, PDFName).decodeText();
  return null;
}

/** 1 for gray and 3 for RGB; null for the color spaces that are left alone. */
function colorChannels(dict: PDFDict): 1 | 3 | null {
  const space = dict.lookup(name("ColorSpace"));
  const named = space instanceof PDFName ? space.decodeText() : null;
  if (named === "DeviceGray") return 1;
  if (named === "DeviceRGB") return 3;
  if (!(space instanceof PDFArray) || !space.size()) return null;
  const kind = space.lookup(0);
  if (!(kind instanceof PDFName)) return null;
  if (kind.decodeText() === "CalGray") return 1;
  if (kind.decodeText() === "CalRGB") return 3;
  if (kind.decodeText() !== "ICCBased") return null;
  const profile = space.lookup(1);
  const channels = profile instanceof PDFRawStream ? numberAt(profile.dict, "N") : null;
  return channels === 1 || channels === 3 ? channels : null;
}

/** Undoes the PNG predictors of a Flate image; null when the data is not what it says. */
function unpredict(data: Buffer, width: number, height: number, channels: number): Buffer | null {
  const stride = width * channels;
  if (data.length < (stride + 1) * height) return null;
  const pixels = Buffer.alloc(stride * height);
  for (let row = 0; row < height; row += 1) {
    const from = row * (stride + 1);
    const to = row * stride;
    const predictor = data[from];
    if (predictor > 4) return null;
    for (let i = 0; i < stride; i += 1) {
      const left = i >= channels ? pixels[to + i - channels] : 0;
      const up = row ? pixels[to + i - stride] : 0;
      const corner = row && i >= channels ? pixels[to + i - stride - channels] : 0;
      let guess = 0;
      if (predictor === 1) guess = left;
      else if (predictor === 2) guess = up;
      else if (predictor === 3) guess = (left + up) >> 1;
      else if (predictor === 4) {
        const base = left + up - corner;
        const [byLeft, byUp, byCorner] = [Math.abs(base - left), Math.abs(base - up), Math.abs(base - corner)];
        guess = byLeft <= byUp && byLeft <= byCorner ? left : byUp <= byCorner ? up : corner;
      }
      pixels[to + i] = data[from + 1 + i] + guess;
    }
  }
  return pixels;
}

/** The pixels of a lossless image, ready for sharp; null when it is not a plain one. */
function losslessPixels(image: PDFRawStream, channels: 1 | 3): Sharp | null {
  const { dict, contents } = image;
  const width = numberAt(dict, "Width");
  const height = numberAt(dict, "Height");
  if (!width || !height || width * height > MAX_PIXELS || numberAt(dict, "BitsPerComponent") !== 8) return null;

  const parameters = dict.lookup(name("DecodeParms"));
  const options = parameters instanceof PDFArray ? parameters.lookup(0) : parameters;
  const predictor = options instanceof PDFDict ? (numberAt(options, "Predictor") ?? 1) : 1;
  if (predictor !== 1 && predictor < 10) return null;
  const size = (width * channels + (predictor === 1 ? 0 : 1)) * height;
  const data = inflateSync(contents, { maxOutputLength: size + 1024 });
  const pixels = predictor === 1 ? data.subarray(0, size) : unpredict(data, width, height, channels);
  return pixels?.length === width * height * channels ? sharp(pixels, { raw: { width, height, channels } }) : null;
}

type Smaller = { data: Buffer; width: number; height: number; profiled: boolean };

async function shrink(image: PDFRawStream): Promise<Smaller | null> {
  const channels = colorChannels(image.dict);
  const filter = onlyFilter(image.dict);
  // A mask by color stops matching once the colors move.
  if (!channels || image.dict.lookup(name("Mask")) instanceof PDFArray) return null;

  let pixels: Sharp | null = null;
  let limit = 1;
  let profiled = false;
  if (filter === "DCTDecode") {
    pixels = sharp(image.contents, { limitInputPixels: MAX_PIXELS });
    const source = await pixels.metadata();
    if (source.format !== "jpeg" || source.channels !== channels) return null;
    profiled = source.icc !== undefined;
  } else if (filter === "FlateDecode") {
    pixels = losslessPixels(image, channels);
    limit = LOSSLESS_TO_JPEG;
  }
  if (!pixels) return null;

  const { data, info } = await pixels
    .resize({ width: MAX_PAGE_IMAGE_SIDE, height: MAX_PAGE_IMAGE_SIDE, fit: "inside", withoutEnlargement: true })
    .toColourspace(channels === 1 ? "b-w" : "srgb")
    .jpeg({ quality: PAGE_JPEG_QUALITY, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  if (info.channels !== channels || data.length >= image.contents.length * limit) return null;
  return { data, width: info.width, height: info.height, profiled };
}

/** The same image with other data: what is not about its coding (masks, names) stays. */
function rewritten(context: PDFContext, image: PDFRawStream, smaller: Smaller): PDFRawStream {
  const dict = image.dict.clone(context);
  dict.set(name("Filter"), name("DCTDecode"));
  dict.delete(name("DecodeParms"));
  dict.set(name("Width"), PDFNumber.of(smaller.width));
  dict.set(name("Height"), PDFNumber.of(smaller.height));
  dict.set(name("BitsPerComponent"), PDFNumber.of(8));
  // sharp already took the colors of the profile inside the JPEG to sRGB.
  if (smaller.profiled) dict.set(name("ColorSpace"), name(colorChannels(image.dict) === 1 ? "DeviceGray" : "DeviceRGB"));
  return PDFRawStream.of(dict, new Uint8Array(smaller.data));
}

const isImage = (object: unknown): object is PDFRawStream =>
  object instanceof PDFRawStream &&
  object.dict.lookup(name("Subtype")) === name("Image") &&
  object.contents.length >= MIN_IMAGE_BYTES;

/** A signature covers exact bytes of the file (/ByteRange): any rewrite makes it invalid. */
const isSigned = (document: PDFDocument) =>
  document.context
    .enumerateIndirectObjects()
    .some(([, object]) => object instanceof PDFDict && object.has(name("ByteRange")));

/**
 * The PDF with lighter images, or null when it has to stay as it came: it is protected,
 * signed or damaged, or it would not get smaller.
 */
export async function optimizePdf(bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer> | null> {
  let document: PDFDocument;
  try {
    // Throws when it has a password.
    document = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch {
    return null;
  }
  if (isSigned(document)) return null;

  const { context } = document;
  // One at a time: each decoded page takes tens of megabytes.
  for (const [reference, object] of context.enumerateIndirectObjects()) {
    if (!isImage(object)) continue;
    const smaller = await shrink(object).catch(() => null);
    if (smaller) context.assign(reference, rewritten(context, object, smaller));
  }

  const saved = new Uint8Array(await document.save({ addDefaultPage: false, updateFieldAppearances: false }));
  if (saved.length > bytes.length * WORTH_REWRITING) return null;
  const check = await PDFDocument.load(saved, { updateMetadata: false }).catch(() => null);
  return check?.getPageCount() === document.getPageCount() ? saved : null;
}
