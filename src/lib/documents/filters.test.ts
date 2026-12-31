import { describe, expect, it } from "vitest";

import { documentFiltersHref, documentWords, parseDocumentFilters } from "./filters";

describe("filters of the documents of the admin", () => {
  it("reads the address and ignores what it does not know", () => {
    expect(parseDocumentFilters({ q: "  sofía ", dias: "30", ver: "100" })).toEqual({ audience: "athlete", q: "sofía", days: 30, shown: 100 });
    expect(parseDocumentFilters({ dias: "12", ver: "-5" })).toEqual({ audience: "athlete", q: "", days: null, shown: 50 });
    expect(parseDocumentFilters({ dias: ["7", "30"], ver: "99999" })).toEqual({ audience: "athlete", q: "", days: 7, shown: 950 });
    expect(parseDocumentFilters({ ver: "abc" }).shown).toBe(50);
  });

  it("leaves the defaults out of the address", () => {
    const filters = parseDocumentFilters({ q: "medico" });
    expect(documentFiltersHref(filters, {})).toBe("/admin/documentos?q=medico");
    expect(documentFiltersHref(filters, { days: 7, shown: 100 })).toBe("/admin/documentos?q=medico&dias=7&ver=100");
    expect(documentFiltersHref(filters, { q: "" })).toBe("/admin/documentos");
  });

  it("keeps the list of the coaches in the address", () => {
    const filters = parseDocumentFilters({ de: "entrenadores", q: "hoja" });
    expect(filters.audience).toBe("coach");
    expect(documentFiltersHref(filters, { q: "" })).toBe("/admin/documentos?de=entrenadores");
    expect(parseDocumentFilters({ de: "nadie" }).audience).toBe("athlete");
  });

  it("looks for words, without signs", () => {
    expect(documentWords(parseDocumentFilters({ q: "certificado, (médico) %" }))).toEqual(["certificado", "médico"]);
  });
});
