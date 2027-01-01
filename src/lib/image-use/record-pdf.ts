import "server-only";

import { type PDFFont, type PDFImage, PDFDocument, type PDFPage, StandardFonts, rgb } from "pdf-lib";
import sharp from "sharp";

import { type ImageRecord, NOT_INTACT, NO_IMAGE, RECORD_TITLE, recordFields, recordStatus } from "./record";

/*
 * The record of a signed permission as a PDF (ADR-0040), on letter pages. It is built when it is
 * asked for, from what the database keeps, and it is saved nowhere.
 */

const PAGE = { width: 612, height: 792 };
const MARGIN = 48;
const WIDTH = PAGE.width - MARGIN * 2;
/** Where the values start, on the right of their labels. */
const VALUE_X = 110;

const TEXT = rgb(0.08, 0.1, 0.16);
const MUTED = rgb(0.36, 0.4, 0.48);
const LINE = rgb(0.82, 0.85, 0.9);

const SIGNATURE = { width: 230, height: 104 };

/** The fonts of every PDF reader draw Latin letters only: anything else would break the file. */
function printable(font: PDFFont, text: string): string {
  const known = new Set(font.getCharacterSet());
  return [...text.normalize("NFC").replace(/[\u00a0\u202f]/g, " ")]
    .map((char) => (known.has(char.codePointAt(0) ?? 0) ? char : "?"))
    .join("");
}

/** Lines that fit in the width; a word longer than a line, like a code, is cut. */
function wrap(font: PDFFont, text: string, size: number, width: number): string[] {
  const fits = (line: string) => font.widthOfTextAtSize(line, size) <= width;
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    let rest = word;
    if (fits(line ? `${line} ${rest}` : rest)) {
      line = line ? `${line} ${rest}` : rest;
      continue;
    }
    if (line) lines.push(line);
    while (!fits(rest)) {
      let end = rest.length - 1;
      while (end > 1 && !fits(rest.slice(0, end))) end -= 1;
      lines.push(rest.slice(0, end));
      rest = rest.slice(end);
    }
    line = rest;
  }
  return [...lines, line];
}

/** Writes from top to bottom and opens a page when there is no room left. */
class Writer {
  private page: PDFPage;
  private y = PAGE.height - MARGIN;

  constructor(
    private readonly pdf: PDFDocument,
    private readonly fonts: { regular: PDFFont; bold: PDFFont },
  ) {
    this.page = pdf.addPage([PAGE.width, PAGE.height]);
  }

  /** Keeps what comes next together. */
  reserve(height: number) {
    if (this.y - height >= MARGIN) return;
    this.page = this.pdf.addPage([PAGE.width, PAGE.height]);
    this.y = PAGE.height - MARGIN;
  }

  space(height: number) {
    this.y -= height;
  }

  text(text: string, { size = 10, bold = false, color = TEXT, x = 0 } = {}) {
    const font = bold ? this.fonts.bold : this.fonts.regular;
    for (const line of wrap(font, printable(font, text), size, WIDTH - x)) {
      this.reserve(size * 1.5);
      this.y -= size * 1.5;
      this.page.drawText(line, { x: MARGIN + x, y: this.y + size * 0.4, size, font, color });
    }
  }

  field(label: string, value: string) {
    this.reserve(15);
    const { y, page } = this;
    this.text(label, { color: MUTED });
    if (page === this.page) this.y = y;
    this.text(value, { x: VALUE_X });
  }

  heading(text: string) {
    this.reserve(48);
    this.space(14);
    this.text(text, { size: 12, bold: true });
    this.space(2);
  }

  image(image: PDFImage) {
    const { width, height } = SIGNATURE;
    this.reserve(height + 8);
    this.y -= height + 4;
    this.page.drawRectangle({ x: MARGIN, y: this.y, width, height, borderColor: LINE, borderWidth: 1 });
    const size = image.scaleToFit(width - 16, height - 16);
    this.page.drawImage(image, {
      ...size,
      x: MARGIN + (width - size.width) / 2,
      y: this.y + (height - size.height) / 2,
    });
    this.space(4);
  }
}

/** `signature`: the WebP file, or null when it could not be read. */
export async function recordPdf(record: ImageRecord, signature: Uint8Array | null): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(RECORD_TITLE);
  pdf.setLanguage("es-CO");
  const [regular, bold] = await Promise.all([
    pdf.embedFont(StandardFonts.Helvetica),
    pdf.embedFont(StandardFonts.HelveticaBold),
  ]);
  const writer = new Writer(pdf, { regular, bold });

  writer.text("Latin Pro", { size: 10, bold: true, color: MUTED });
  writer.text(RECORD_TITLE, { size: 17, bold: true });
  writer.space(4);
  for (const line of recordStatus(record)) writer.text(line, { size: 11 });
  if (!record.intact) writer.text(NOT_INTACT, { size: 11, bold: true });

  const [signer, athlete, how] = recordFields(record);
  for (const { title, lines } of [signer, athlete]) {
    writer.heading(title);
    for (const [label, value] of lines) writer.field(label, value);
  }

  writer.heading(`Texto firmado: ${record.title}, versión ${record.version}`);
  for (const paragraph of record.body.split("\n")) {
    if (paragraph.trim()) writer.text(paragraph);
    else writer.space(7);
  }

  writer.reserve(SIGNATURE.height + 70);
  writer.heading("Firma");
  if (signature) writer.image(await pdf.embedPng(await sharp(signature).png().toBuffer()));
  else writer.text(NO_IMAGE);

  writer.heading(how.title);
  for (const [label, value] of how.lines) writer.field(label, value);
  return pdf.save();
}
