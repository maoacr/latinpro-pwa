import { describe, expect, it } from "vitest";

import { athleteFiltersHref, parseAthleteFilters, parseProfileTab, searchTerms } from "./filters";

describe("athlete list filters (S7)", () => {
  it("defaults to active athletes, every level and modality, no search", () => {
    expect(parseAthleteFilters({})).toEqual({
      q: "",
      status: "active",
      modality: null,
      level: null,
      photos: null,
    });
  });

  it("reads the status, modality and level", () => {
    expect(
      parseAthleteFilters({ estado: "retired", modalidad: "competitive", nivel: "4", fotos: "no", q: "  sofi " }),
    ).toEqual({ q: "sofi", status: "retired", modality: "competitive", level: 4, photos: "no" });
  });

  it("ignores unknown values instead of failing", () => {
    expect(
      parseAthleteFilters({ estado: "x", modalidad: "otra", nivel: "9", fotos: "x", q: ["a", "b"] }),
    ).toEqual({ q: "a", status: "active", modality: null, level: null, photos: null });
  });

  it("bounds the search text", () => {
    expect(parseAthleteFilters({ q: "a".repeat(200) }).q).toHaveLength(64);
  });

  it("splits the search into safe terms (letters, digits)", () => {
    expect(searchTerms("Sofía  ramírez")).toEqual(["Sofía", "ramírez"]);
    expect(searchTerms("a,b.(c)*%_")).toEqual(["abc"]);
    expect(searchTerms("  ")).toEqual([]);
  });

  it("builds hrefs that keep the other filters and drop defaults", () => {
    const current = parseAthleteFilters({ q: "sofi", nivel: "2" });
    expect(athleteFiltersHref(current, { status: "inactive" })).toBe(
      "/admin/deportistas?q=sofi&estado=inactive&nivel=2",
    );
    expect(athleteFiltersHref(current, { level: null })).toBe("/admin/deportistas?q=sofi");
    expect(athleteFiltersHref(parseAthleteFilters({}), {})).toBe("/admin/deportistas");
  });
});

describe("parseProfileTab", () => {
  it("reads the tab of the address, 'Datos' when it is not one", () => {
    expect(["asistencia", "pagos", "documentos", "salud", "terminos", "otra", ""].map(parseProfileTab)).toEqual([
      "asistencia",
      "pagos",
      "documentos",
      "salud",
      "terminos",
      "datos",
      "datos",
    ]);
  });
});
