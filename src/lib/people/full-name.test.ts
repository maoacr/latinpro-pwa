import { describe, expect, it } from "vitest";

import { EMPTY_NAME, fullName, nameValues, splitFullName } from "./full-name";

const NO_PARTS = { firstName: null, secondName: null, firstSurname: null, secondSurname: null };

describe("fullName", () => {
  it("joins the parts that exist", () => {
    expect(fullName({ firstName: "Ana", secondName: null, firstSurname: "Ruiz", secondSurname: "Gómez" })).toBe(
      "Ana Ruiz Gómez",
    );
  });
});

describe("splitFullName", () => {
  it("fills in only the names with one possible reading", () => {
    expect(splitFullName("Marta  Gómez")).toEqual({ ...EMPTY_NAME, firstName: "Marta", firstSurname: "Gómez" });
    expect(splitFullName("Ana María Ruiz Gómez")).toEqual({
      firstName: "Ana",
      secondName: "María",
      firstSurname: "Ruiz",
      secondSurname: "Gómez",
    });
  });

  it.each(["Marta", "Ana Ruiz Gómez", "Ana de la Cruz", "Ana María Ruiz Gómez Peña"])(
    "leaves %j for the person to write",
    (name) => expect(splitFullName(name)).toEqual(EMPTY_NAME),
  );
});

describe("nameValues", () => {
  it("prefers the parts, then the single field, then empty", () => {
    const parts = { firstName: "Ana", secondName: null, firstSurname: "Ruiz", secondSurname: null };
    expect(nameValues(parts, "Otra Persona")).toEqual({ ...EMPTY_NAME, firstName: "Ana", firstSurname: "Ruiz" });
    expect(nameValues(NO_PARTS, "Marta Gómez")).toMatchObject({ firstName: "Marta", firstSurname: "Gómez" });
    expect(nameValues(NO_PARTS, null)).toEqual(EMPTY_NAME);
  });
});
