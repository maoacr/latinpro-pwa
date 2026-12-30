import { describe, expect, it } from "vitest";

import {
  PACKAGE_MESSAGES,
  type PackageFormValues,
  duplicatePackageMessage,
  formatPriceCop,
  packageFieldErrors,
  packageMeta,
  parsePackageForm,
} from "./packages-schema";

/*
 * Package form rules (S12; ADR-0009, ADR-0011). The schema is the source of truth for
 * the client form and the server action, so every rule is asserted here once.
 */

const DISCIPLINE = "7f9d9b1e-0000-4000-8000-000000000001";

function values(overrides: Partial<PackageFormValues> = {}): PackageFormValues {
  return {
    name: "Paquete de 8 clases",
    disciplineId: DISCIPLINE,
    modality: "competitive",
    level: "2",
    classesPerMonth: "8",
    priceCop: "180000",
    active: true,
    ...overrides,
  };
}

describe("parsePackageForm (S12)", () => {
  it("parses a competitive package into its stored shape", () => {
    const parsed = parsePackageForm(values());
    expect(parsed.success && parsed.data).toEqual({
      name: "Paquete de 8 clases",
      disciplineId: DISCIPLINE,
      modality: "competitive",
      level: 2,
      classesPerMonth: 8,
      priceCop: 180000,
      active: true,
    });
  });

  it("drops the level of a recreational package instead of storing the stale value", () => {
    const parsed = parsePackageForm(values({ modality: "recreational", level: "3" }));
    expect(parsed.success && parsed.data.level).toBeNull();
  });

  it("trims the name and collapses inner whitespace", () => {
    const parsed = parsePackageForm(values({ name: "  Paquete   de 8 clases " }));
    expect(parsed.success && parsed.data.name).toBe("Paquete de 8 clases");
  });

  it.each([
    ["an empty name", { name: "   " }, "name", PACKAGE_MESSAGES.nameRequired],
    ["a name over 60 characters", { name: "P".repeat(61) }, "name", PACKAGE_MESSAGES.nameTooLong],
    ["no discipline", { disciplineId: "" }, "disciplineId", PACKAGE_MESSAGES.disciplineRequired],
    ["no modality", { modality: "" }, "modality", PACKAGE_MESSAGES.modalityRequired],
    ["an unknown modality", { modality: "mixta" }, "modality", PACKAGE_MESSAGES.modalityRequired],
    ["competitive without level", { level: "" }, "level", PACKAGE_MESSAGES.levelRequired],
    ["a level above 5", { level: "6" }, "level", PACKAGE_MESSAGES.levelRequired],
    ["no classes", { classesPerMonth: "" }, "classesPerMonth", PACKAGE_MESSAGES.classesRequired],
    ["zero classes", { classesPerMonth: "0" }, "classesPerMonth", PACKAGE_MESSAGES.classesPositive],
    ["fractional classes", { classesPerMonth: "8.5" }, "classesPerMonth", PACKAGE_MESSAGES.classesInteger],
    ["no price", { priceCop: "" }, "priceCop", PACKAGE_MESSAGES.priceRequired],
    ["a zero price", { priceCop: "0" }, "priceCop", PACKAGE_MESSAGES.pricePositive],
    ["a negative price", { priceCop: "-1000" }, "priceCop", PACKAGE_MESSAGES.pricePositive],
    ["a price with cents", { priceCop: "180000.50" }, "priceCop", PACKAGE_MESSAGES.priceInteger],
    ["a price with separators", { priceCop: "180.000" }, "priceCop", PACKAGE_MESSAGES.priceInteger],
  ])("rejects %s", (_case, overrides, field, message) => {
    const parsed = parsePackageForm(values(overrides as Partial<PackageFormValues>));
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(packageFieldErrors(parsed.error)[field]).toBe(message);
  });

  it("accepts a recreational package with no level", () => {
    const parsed = parsePackageForm(values({ modality: "recreational", level: "" }));
    expect(parsed.success).toBe(true);
  });

  it("reports every invalid field at once, so the form can show them together", () => {
    const parsed = parsePackageForm(values({ name: " ", priceCop: "0", classesPerMonth: "0" }));
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(Object.keys(packageFieldErrors(parsed.error)).sort()).toEqual([
      "classesPerMonth",
      "name",
      "priceCop",
    ]);
  });
});

describe("duplicatePackageMessage (S12)", () => {
  it("names the level for a competitive package", () => {
    expect(
      duplicatePackageMessage({
        classesPerMonth: 8,
        modality: "competitive",
        level: 2,
        discipline: "Gimnasia artística",
        hasLevels: true,
      }),
    ).toBe("Ya existe un paquete de 8 clases para Nivel 2 en Gimnasia artística.");
  });

  it("names the modality for a recreational package, which has no level", () => {
    expect(
      duplicatePackageMessage({
        classesPerMonth: 4,
        modality: "recreational",
        level: null,
        discipline: "Gimnasia artística",
        hasLevels: true,
      }),
    ).toBe("Ya existe un paquete de 4 clases para Recreativo en Gimnasia artística.");
  });

  it("writes one class in singular, and no level for Porras", () => {
    expect(
      duplicatePackageMessage({
        classesPerMonth: 1,
        modality: "recreational",
        level: null,
        discipline: "Porras",
        hasLevels: false,
      }),
    ).toBe("Ya existe un paquete de 1 clase en Porras.");
  });
});

describe("packageMeta (S12)", () => {
  it("reads as the designed row: price, discipline, modality and level", () => {
    expect(
      packageMeta({
        priceCop: 180000,
        discipline: "Gimnasia artística",
        hasLevels: true,
        modality: "competitive",
        level: 2,
      }),
    ).toBe("$180.000 COP al mes · Gimnasia artística · Competitivo · Nivel 2");
  });

  it("names the modality alone when there is no level", () => {
    expect(
      packageMeta({
        priceCop: 90000,
        discipline: "Gimnasia artística",
        hasLevels: true,
        modality: "recreational",
        level: null,
      }),
    ).toBe("$90.000 COP al mes · Gimnasia artística · Recreativo");
  });

  it("names only the discipline for Porras, and Prenivel by its name (L65)", () => {
    const cheer = { priceCop: 90000, discipline: "Porras", hasLevels: false, modality: "recreational", level: null } as const;
    expect(packageMeta(cheer)).toBe("$90.000 COP al mes · Porras");
    const prelevel = { ...cheer, discipline: "Gimnasia artística", hasLevels: true, modality: "competitive", level: 0 } as const;
    expect(packageMeta(prelevel)).toBe("$90.000 COP al mes · Gimnasia artística · Competitivo · Prenivel");
  });
});

describe("formatPriceCop (S12, ADR-0011)", () => {
  it.each([
    [180000, "$180.000"],
    [45000, "$45.000"],
    [1500000, "$1.500.000"],
    [900, "$900"],
  ])("writes %s with Colombian thousand separators", (value, expected) => {
    expect(formatPriceCop(value)).toBe(expected);
  });
});
