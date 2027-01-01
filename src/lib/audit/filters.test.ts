import { describe, expect, it } from "vitest";

import { AUDIT_PATH, type AuditFilters, auditHref, isFiltered, parseAuditFilters } from "./filters";

const NONE: AuditFilters = { area: null, q: "", from: "", to: "", page: 1 };

describe("filters of the audit log (ADR-0036, L99)", () => {
  it("reads the address", () => {
    expect(
      parseAuditFilters({ seccion: "pagos", q: "  Sofía ", desde: "2027-01-01", hasta: "2027-01-31", pagina: "2" }),
    ).toEqual({ area: "payments", q: "Sofía", from: "2027-01-01", to: "2027-01-31", page: 2 });
  });

  it("leaves out what makes no sense", () => {
    expect(
      parseAuditFilters({ seccion: "otra", q: ["a", "b"], desde: "2027-02-31", hasta: "ayer", pagina: "-1" }),
    ).toEqual({ ...NONE, q: "a" });
    expect(parseAuditFilters({ q: "x".repeat(200) }).q).toHaveLength(64);
  });

  it("puts the days in order", () => {
    expect(parseAuditFilters({ desde: "2027-01-31", hasta: "2027-01-01" })).toMatchObject({
      from: "2027-01-01",
      to: "2027-01-31",
    });
  });

  it("writes the address, and another filter goes back to the first page", () => {
    expect(auditHref(NONE, {})).toBe(AUDIT_PATH);
    const filters: AuditFilters = { area: "athletes", q: "sofía r", from: "2027-01-01", to: "", page: 3 };
    expect(auditHref(filters, { page: 4 })).toBe(
      `${AUDIT_PATH}?seccion=deportistas&q=sof%C3%ADa+r&desde=2027-01-01&pagina=4`,
    );
    expect(auditHref(filters, { area: "settings" })).toBe(
      `${AUDIT_PATH}?seccion=configuracion&q=sof%C3%ADa+r&desde=2027-01-01`,
    );
  });

  it("knows whether something is filtered: a page is not a filter", () => {
    expect(isFiltered({ ...NONE, page: 4 })).toBe(false);
    expect(isFiltered({ ...NONE, to: "2027-01-01" })).toBe(true);
  });
});
