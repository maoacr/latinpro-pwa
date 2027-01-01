// @vitest-environment node
import { inflateSync } from "node:zlib";

import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { sha256 } from "./clean-signature";
import { NOT_INTACT, NO_IMAGE } from "./record";
import { imageRecordPdf } from "./record-data";

type Client = Parameters<typeof imageRecordPdf>[0];

const ROW = {
  title: "Permiso para usar fotos y videos",
  version: 1,
  body: "Texto provisional\n\nAutorizo a la academia.",
  answered_at: "2027-01-03T15:32:00Z",
  withdrawn_at: null as string | null,
  ip: "203.0.113.9",
  user_agent: "Mozilla/5.0 (iPhone)",
  signature_method: "drawn",
  signer_name: "Marta Gómez Ruiz 🤸",
  signer_doc_type: "CC",
  signer_doc_number: "99887766",
  signer_relationship: "Madre",
  athlete_name: "Sofía Ramírez Gómez",
  athlete_doc_type: "TI",
  athlete_doc_number: "1072345678",
  evidence_sha256: "ab".repeat(32),
  intact: true,
};

let signature: Buffer;
const download = vi.fn();

const clientWith = (rows: object[]) =>
  ({ rpc: async () => ({ data: rows, error: null }), storage: { from: () => ({ download }) } }) as unknown as Client;

/** The text and the images of the PDF: pdf-lib writes the letters of the page as hexadecimal codes. */
async function read(pdf: Uint8Array) {
  const raw = Buffer.from(pdf);
  const text = [...raw.toString("latin1").matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)]
    .map(([, stream]) => {
      try {
        return inflateSync(Buffer.from(stream, "latin1")).toString("latin1");
      } catch {
        return "";
      }
    })
    .join("\n");
  const words = [...text.matchAll(/<([0-9A-F]+)> Tj/g)].map(([, hex]) => Buffer.from(hex, "hex").toString("latin1"));
  return { text: words.join("\n"), hasImage: / Do/.test(text), pages: (await PDFDocument.load(pdf)).getPageCount() };
}

beforeEach(async () => {
  signature = await sharp({ create: { width: 600, height: 360, channels: 3, background: "white" } }).webp().toBuffer();
  download.mockReset().mockResolvedValue({ data: new Blob([new Uint8Array(signature)]), error: null });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const row = (change: object = {}) => ({ ...ROW, signature_path: `x/y-${sha256(signature)}.webp`, ...change });

it("holds the text, who signed, for whom, how, and the signature", async () => {
  const { text, hasImage, pages } = await read((await imageRecordPdf(clientWith([row()]), 1))!);
  for (const part of [
    "Firmado el 3 de enero de 2027 a las 10:32 a. m.",
    "Marta Gómez Ruiz ?",
    "99887766",
    "Madre",
    "Sofía Ramírez Gómez",
    "Texto firmado: Permiso para usar fotos y videos, versión 1",
    "Autorizo a la academia.",
    "Dibujada en la pantalla",
    "203.0.113.9",
    "Mozilla/5.0 (iPhone)",
  ]) {
    expect(text).toContain(part);
  }
  expect(text).not.toContain("Retirado");
  expect(hasImage).toBe(true);
  expect(pages).toBe(1);
});

it("stays after the permission is withdrawn, and says when", async () => {
  const { text } = await read((await imageRecordPdf(clientWith([row({ withdrawn_at: "2027-02-01T20:00:00Z" })]), 1))!);
  expect(text).toMatch(/Retirado el 1 de febrero de 2027/);
});

it("says it when the image or the data are not what was signed", async () => {
  const pdf = await imageRecordPdf(clientWith([row({ signature_path: `x/y-${"0".repeat(64)}.webp`, intact: false })]), 1);
  const { text, hasImage } = await read(pdf!);
  expect(text).toContain(NO_IMAGE);
  expect(text).toContain(NOT_INTACT);
  expect(hasImage).toBe(false);
});

it("a very long text goes on in more pages", async () => {
  const { pages } = await read((await imageRecordPdf(clientWith([row({ body: "Autorizo a la academia. ".repeat(600) })]), 1))!);
  expect(pages).toBeGreaterThan(2);
});

it("does not exist for whoever may not read it", async () => {
  expect(await imageRecordPdf(clientWith([]), 1)).toBeNull();
  expect(download).not.toHaveBeenCalled();
});

it("fits on one page with the text of a guardian and the details of a real phone, also once withdrawn", async () => {
  const body = [
    "Texto provisional, pendiente de revisión legal.",
    "Autorizo a la academia a tomar y publicar fotos y videos de la deportista en sus redes sociales, su página web y su publicidad. Es opcional. Si no autorizas, la deportista entrena y compite igual. Puedes retirar el permiso cuando quieras.",
    "Le expliqué a la deportista dónde se pueden ver sus fotos y videos, y escuché su opinión.",
    "Firmo este permiso como representante legal de la deportista. La firma es mía.",
    "Puedes firmar después. Sin tu firma no publicamos fotos ni videos. La guardamos con este texto, tus datos, la fecha, la hora, la dirección IP y el dispositivo, solo como constancia de este permiso.",
  ].join("\n\n");
  const real = row({
    body,
    withdrawn_at: "2027-02-03T15:32:00Z",
    ip: "2800:0484:1f7f:6a80:5d1c:9f3e:77ab:12cd",
    user_agent:
      "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36",
    signer_name: "María Fernanda Rodríguez Santamaría",
    athlete_name: "Ana Valentina Montenegro Rodríguez",
  });
  expect((await read((await imageRecordPdf(clientWith([real]), 1))!)).pages).toBe(1);
});
