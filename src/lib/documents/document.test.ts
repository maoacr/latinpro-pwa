import { describe, expect, it } from "vitest";

import {
  type ChecklistItem,
  DOCUMENT_MESSAGES,
  documentMeta,
  documentTypeError,
  isObjectOf,
  nameError,
  objectName,
  progressOf,
  progressText,
  sizeText,
} from "./document";

const ID = "11111111-1111-4111-8111-111111111111";
const UNIQUE = "22222222-2222-4222-8222-222222222222";

describe("name of a requested document", () => {
  it("asks for one, up to 80 characters as the database counts them", () => {
    expect(nameError("   ")).toBe(DOCUMENT_MESSAGES.nameRequired);
    expect(nameError("a".repeat(81))).toBe(DOCUMENT_MESSAGES.nameLong);
    expect(nameError(` ${"🤸".repeat(80)} `)).toBeNull();
  });
});

describe("progress of a person", () => {
  const item = (delivered: boolean, requested = true): ChecklistItem => ({
    requestId: "r", name: "X", requested,
    document: delivered ? { id: "d", name: "X", mimeType: "application/pdf", sizeBytes: 1, uploadedAt: "2026-12-30T15:00:00Z", byAcademy: false } : null,
  });

  it.each([
    [[item(false), item(false), item(true)], "Te faltan 2 de 3 documentos.", "Le faltan 2 de 3 documentos."],
    [[item(false)], "Te falta 1 de 1 documento.", "Le falta 1 de 1 documento."],
    // The file of what is no longer asked does not count.
    [[item(true), item(true, false)], "Entregaste todos los documentos solicitados.", "Entregó todos los documentos solicitados."],
  ])("%#", (items, hers, theirs) => {
    expect(progressText(progressOf(items))).toBe(hers);
    expect(progressText(progressOf(items), "third")).toBe(theirs);
  });

  it("counts the permission of photos and videos as one more (ADR-0040)", () => {
    expect(progressOf([item(true)], true)).toEqual({ asked: 2, pending: 1 });
    expect(progressOf([item(true)], false)).toEqual({ asked: 2, pending: 0 });
    expect(progressOf([], null)).toEqual({ asked: 0, pending: 0 });
  });
});

describe("file of a document", () => {
  it("takes PDF and photos", () => {
    expect(["application/pdf", "image/jpeg", "image/png"].map(documentTypeError)).toEqual([null, null, null]);
    expect(["application/msword", "text/html", ""].map(documentTypeError)).toEqual(Array(3).fill(DOCUMENT_MESSAGES.type));
  });

  it("only takes an object of the inbox with our own name, in her folder", () => {
    const path = objectName(ID, "application/pdf", UNIQUE);
    expect(path).toBe(`${ID}/${UNIQUE}.pdf`);
    expect(isObjectOf(ID, path)).toBe(true);
    for (const other of [`${UNIQUE}/${UNIQUE}.pdf`, `${ID}/../${UNIQUE}.pdf`, `${ID}/a/${UNIQUE}.pdf`, `${ID}/${UNIQUE}.html`, `${ID}/`]) {
      expect(isObjectOf(ID, other)).toBe(false);
    }
  });

  it("says what it is, how much it weighs and the day in Bogotá", () => {
    const meta = { mimeType: "application/pdf", sizeBytes: 430_000, uploadedAt: "2026-12-31T03:00:00Z" };
    expect(documentMeta(meta)).toBe("PDF · 420 KB · 30 dic 2026");
    expect(documentMeta({ ...meta, mimeType: "image/webp", sizeBytes: 1_300_000 })).toBe("Foto · 1,2 MB · 30 dic 2026");
    expect(sizeText(10 * 1024 * 1024)).toBe("10 MB");
    expect(sizeText(12)).toBe("1 KB");
  });
});
