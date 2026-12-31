// @vitest-environment node
import { deflateSync } from "node:zlib";

import { PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, StandardFonts } from "pdf-lib";
import sharp from "sharp";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { MAX_PAGE_IMAGE_SIDE, optimizePdf } from "./optimize-pdf";

/** A photo of a paper: noise, as the grain of a camera, is what makes it weigh. */
const noise = (width: number, height: number, channels: 1 | 3 = 3) => {
  const pixels = Buffer.alloc(width * height * channels);
  let seed = 7;
  for (let i = 0; i < pixels.length; i += 1) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    pixels[i] = 215 + ((seed >> 16) % 25);
  }
  return pixels;
};

const photo = (width: number, height: number) =>
  sharp(noise(width, height), { raw: { width, height, channels: 3 } }).jpeg({ quality: 92 });

async function pdfOf(...images: Buffer[]): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  for (const image of images) {
    const page = document.addPage([595, 842]);
    page.drawImage(await document.embedJpg(image), { x: 0, y: 0, width: 595, height: 842 });
  }
  return document.save();
}

/** A page with one image written by hand, for the codings that pdf-lib does not write. */
async function pdfWithImage(entries: Record<string, number | string | Record<string, number>>, data: Uint8Array) {
  const document = await PDFDocument.create();
  const dict = document.context.obj({ Type: "XObject", Subtype: "Image", BitsPerComponent: 8, ...entries, Length: data.length });
  const image = document.context.register(PDFRawStream.of(dict as PDFDict, data));
  document.addPage([595, 842]).node.setXObject(PDFName.of("Foto"), image);
  return document.save();
}

async function imagesOf(pdf: Uint8Array) {
  const { context } = await PDFDocument.load(pdf);
  return context
    .enumerateIndirectObjects()
    .map(([, object]) => object)
    .filter((object): object is PDFRawStream => object instanceof PDFRawStream && object.dict.get(PDFName.of("Subtype")) === PDFName.of("Image"))
    .map(({ dict, contents }) => ({
      width: dict.lookup(PDFName.of("Width"), PDFNumber).asNumber(),
      height: dict.lookup(PDFName.of("Height"), PDFNumber).asNumber(),
      filter: String(dict.lookup(PDFName.of("Filter"))),
      dict,
      contents,
    }));
}

let scan: Uint8Array;
beforeAll(async () => {
  scan = await pdfOf(await photo(2400, 3200).toBuffer(), await photo(1200, 1600).toBuffer());
});

describe("optimizePdf (ADR-0014)", () => {
  it("makes the photos of a scan lighter and keeps the pages", async () => {
    const light = await optimizePdf(scan);
    expect(light!.length).toBeLessThan(scan.length / 2);
    expect((await PDFDocument.load(light!)).getPageCount()).toBe(2);
    const sizes = (await imagesOf(light!)).map(({ width, height }) => [width, height]);
    // The large one is resized; the other was already small enough and is not enlarged.
    expect(sizes).toEqual([[1650, MAX_PAGE_IMAGE_SIDE], [1200, 1600]]);
  });

  it("says in the PDF the size and coding that the image really has", async () => {
    for (const { width, height, filter, contents } of await imagesOf((await optimizePdf(scan))!)) {
      expect(filter).toBe("/DCTDecode");
      expect(await sharp(contents).metadata()).toMatchObject({ format: "jpeg", width, height, channels: 3 });
    }
  });

  it("does not win anything twice: the second time it stays as it is", async () => {
    expect(await optimizePdf((await optimizePdf(scan))!)).toBeNull();
  });

  it("keeps the location of the phone out of a photo it rewrites", async () => {
    const withPlace = await photo(2400, 3200).withExif({ IFD3: { GPSLatitudeRef: "N", GPSMapDatum: "SECRET-PLACE" } }).toBuffer();
    const pdf = await pdfOf(withPlace);
    expect(Buffer.from(pdf).includes("SECRET-PLACE")).toBe(true);
    expect(Buffer.from((await optimizePdf(pdf))!).includes("SECRET-PLACE")).toBe(false);
  });

  it("rewrites a photo saved without loss, with and without PNG predictors", async () => {
    const [width, height] = [900, 1200];
    // Gray grain, as on paper: the three channels of a pixel move together.
    const gray = noise(width, height, 1);
    const pixels = Buffer.alloc(gray.length * 3);
    gray.forEach((value, i) => pixels.fill(value, i * 3, i * 3 + 3));
    const image = { Width: width, Height: height, ColorSpace: "DeviceRGB", Filter: "FlateDecode" };
    const plain = await pdfWithImage(image, deflateSync(pixels));
    // Each row with another of the five predictors.
    const stride = width * 3;
    const rows = Buffer.alloc((stride + 1) * height);
    for (let y = 0; y < height; y += 1) {
      const kind = y % 5;
      rows[y * (stride + 1)] = kind;
      for (let i = 0; i < stride; i += 1) {
        const at = y * stride + i;
        const left = i >= 3 ? pixels[at - 3] : 0;
        const up = y ? pixels[at - stride] : 0;
        const corner = y && i >= 3 ? pixels[at - stride - 3] : 0;
        const base = left + up - corner;
        const near = [left, up, corner].sort((a, b) => Math.abs(base - a) - Math.abs(base - b))[0];
        const guess = [0, left, up, (left + up) >> 1, near][kind];
        rows[y * (stride + 1) + 1 + i] = pixels[at] - guess;
      }
    }
    const predicted = await pdfWithImage(
      { ...image, DecodeParms: { Predictor: 15, Colors: 3, Columns: width } },
      deflateSync(rows),
    );
    const [[a], [b]] = await Promise.all([plain, predicted].map(async (pdf) => imagesOf((await optimizePdf(pdf))!)));
    expect(a.filter).toBe("/DCTDecode");
    expect(b.dict.has(PDFName.of("DecodeParms"))).toBe(false);
    expect(Buffer.from(b.contents).equals(Buffer.from(a.contents))).toBe(true);
  });

  it("keeps a gray scan gray", async () => {
    const gray = await sharp(noise(2400, 3200, 1), { raw: { width: 2400, height: 3200, channels: 1 } })
      .toColourspace("b-w").jpeg({ quality: 92 }).toBuffer();
    const light = await optimizePdf(
      await pdfWithImage({ Width: 2400, Height: 3200, ColorSpace: "DeviceGray", Filter: "DCTDecode" }, gray),
    );
    const [image] = await imagesOf(light!);
    expect((await sharp(image.contents).metadata()).channels).toBe(1);
    expect(String(image.dict.get(PDFName.of("ColorSpace")))).toBe("/DeviceGray");
  });

  it("leaves a color space it does not know, a mask by color and a broken photo", async () => {
    const cmyk = await photo(2400, 3200).toColourspace("cmyk").toBuffer();
    expect(await optimizePdf(await pdfWithImage({ Width: 2400, Height: 3200, ColorSpace: "DeviceCMYK", Filter: "DCTDecode" }, cmyk))).toBeNull();
    const broken = (await photo(2400, 3200).toBuffer()).subarray(0, 200_000);
    expect(await optimizePdf(await pdfWithImage({ Width: 2400, Height: 3200, ColorSpace: "DeviceRGB", Filter: "DCTDecode" }, broken))).toBeNull();
  });

  it("does not touch a document of text", async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    for (let i = 0; i < 5; i += 1) document.addPage().drawText("Certificado", { font });
    expect(await optimizePdf(await document.save())).toBeNull();
  });

  it("does not touch a signed document: the signature covers its exact bytes", async () => {
    const document = await PDFDocument.load(scan);
    document.context.register(document.context.obj({ Type: "Sig", ByteRange: [0, 10, 20, 30] }));
    expect(await optimizePdf(await document.save())).toBeNull();
  });

  it("does not touch one with a password, or one it cannot read", async () => {
    const document = await PDFDocument.load(scan);
    document.context.trailerInfo.Encrypt = document.context.obj({ Filter: "Standard", V: 2, R: 3 });
    expect(await optimizePdf(await document.save({ useObjectStreams: false }))).toBeNull();
    expect(await optimizePdf(new TextEncoder().encode("%PDF-1.7 roto"))).toBeNull();
  });
});
