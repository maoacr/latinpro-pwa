import { describe, expect, it } from "vitest";

import { ADULT_DOC_TYPES, DOC_TYPES, docTypeLabel } from "./doc-types";

describe("document types (ADR-0036, L46, L83)", () => {
  it("offers every type to an athlete", () => {
    expect(DOC_TYPES.map(docTypeLabel)).toEqual([
      "CC · Cédula de ciudadanía",
      "TI · Tarjeta de identidad",
      "RC · Registro civil",
    ]);
  });

  it("leaves the civil registry out for coaches and guardians", () => {
    expect(ADULT_DOC_TYPES.map(docTypeLabel)).toEqual([
      "CC · Cédula de ciudadanía",
      "TI · Tarjeta de identidad",
    ]);
  });
});
