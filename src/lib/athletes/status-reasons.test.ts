import { describe, expect, it } from "vitest";

import { STATUS_REASON_KINDS, STATUS_REASON_LABEL, statusReasonText } from "./status-reasons";

describe("status reasons (S10, ADR-0036)", () => {
  it("lists the five designed reasons in order", () => {
    expect(STATUS_REASON_KINDS.map((kind) => STATUS_REASON_LABEL[kind])).toEqual([
      "Lesión",
      "Cambio de ciudad",
      "Motivos económicos",
      "Cambio de academia",
      "Otro",
    ]);
  });

  it("reads a listed reason by its label and Otro by its free text", () => {
    expect(statusReasonText("injury", null)).toBe("Lesión");
    expect(statusReasonText("city_change", null)).toBe("Cambio de ciudad");
    expect(statusReasonText("economic", null)).toBe("Motivos económicos");
    expect(statusReasonText("academy_change", null)).toBe("Cambio de academia");
    expect(statusReasonText("other", "Viaje largo")).toBe("Viaje largo");
  });

  it("falls back for rows without a reason", () => {
    expect(statusReasonText("other", null)).toBe("Otro");
    expect(statusReasonText(null, "Texto anterior")).toBe("Texto anterior");
    expect(statusReasonText(null, null)).toBe("Sin motivo registrado");
  });
});
