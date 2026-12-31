import { describe, expect, it } from "vitest";

import { EMPTY_HOME, NO_ADDITIONAL_DATA, parseAdditionalData } from "./additional-data";

const TODAY = "2026-12-31";
const parse = (values: object, isMinor = true) =>
  parseAdditionalData({ ...NO_ADDITIONAL_DATA, ...values }, isMinor, TODAY);
const home = {
  ...EMPTY_HOME,
  roadType: "calle",
  roadNumber: "7",
  crossNumber: "12",
  plate: "34",
  placeType: "house",
  neighborhood: "Balmoral",
  city: "Fusagasugá",
};

describe("parseAdditionalData (ADR-0036)", () => {
  it.each([[NO_ADDITIONAL_DATA], [undefined], [{}]])("nothing written is nothing to save", (values) => {
    expect(parseAdditionalData(values, true, TODAY)).toEqual({ success: true, data: null });
  });

  it("takes one field alone", () => {
    expect(parse({ phone: "310 555 0101" })).toEqual({
      success: true,
      data: { birthDate: null, phone: "3105550101", home: null, guardian: null, emergency: null },
    });
  });

  it("an address goes with its neighborhood and city", () => {
    expect(parse({ home })).toMatchObject({
      success: true,
      data: { home: { address: { roadType: "calle", plate: "34" }, neighborhood: "Balmoral", city: "Fusagasugá" } },
    });
    expect(parse({ home: { ...home, city: "" } })).toEqual({
      success: false,
      errors: { home: { city: "Escribe la ciudad." } },
    });
  });

  it("collects the errors of every group at once", () => {
    const result = parse({ birthDate: "2030-01-01", phone: "12", home: EMPTY_HOME, guardian: { hasSecond: false }, emergency: {} });
    expect(result.success === false && Object.keys(result.errors)).toEqual(["personal", "home", "guardian", "emergency"]);
    expect(result.success === false && result.errors.personal).toEqual({
      birthDate: "Revisa la fecha de nacimiento.",
      phone: "Escribe un celular de 10 dígitos.",
    });
  });

  it("the guardian of an adult does not count, not even her errors", () => {
    expect(parse({ guardian: {} }, false)).toEqual({ success: true, data: null });
  });

  it("health and acceptances have no place here", () => {
    const result = parse({ phone: "3105550101", salud: { allergies: "Penicilina" }, termsAccepted: true });
    expect(JSON.stringify(result)).not.toMatch(/Penicilina|terms/);
  });

  it("refuses another shape", () => {
    expect(parse({ guardian: "Marta" })).toEqual({ success: false, errors: {} });
  });
});
