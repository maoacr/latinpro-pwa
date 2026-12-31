import { describe, expect, it } from "vitest";

import { acceptanceRows, acceptanceText } from "./acceptances";

const terms = (version: number) => ({ id: `t${version}`, kind: "terms" as const, version, title: "Términos y condiciones" });
const policy = { id: "p1", kind: "data_policy" as const, version: 1, title: "Política de datos" };
const guardian = { name: "Carlos Ramírez", relationship: "Padre" };
const accepted = (document: ReturnType<typeof terms> | typeof policy, acceptedAt: string) => ({ ...document, acceptedAt, guardian });
const summary = (rows: ReturnType<typeof acceptanceRows>) =>
  rows.map(({ kind, version, accepted: row }) => `${kind} ${version} ${row ? row.acceptedAt : "pending"}`);

describe("acceptanceRows (ADR-0021)", () => {
  it("an athlete who has not entered has everything pending", () => {
    expect(summary(acceptanceRows([terms(1), policy], []))).toEqual(["terms 1 pending", "data_policy 1 pending"]);
  });

  it("a new version is pending over the one she accepted, which stays", () => {
    const rows = acceptanceRows([terms(3), policy], [accepted(terms(1), "2026-01-01"), accepted(terms(2), "2026-06-01"), accepted(policy, "2026-01-01")]);
    expect(summary(rows)).toEqual(["terms 3 pending", "terms 2 2026-06-01", "terms 1 2026-01-01", "data_policy 1 2026-01-01"]);
  });

  it("no published documents, no rows", () => {
    expect(acceptanceRows([], [])).toEqual([]);
  });
});

describe("acceptanceText", () => {
  // Intl puts narrow spaces around "a. m.".
  const text = (...args: Parameters<typeof acceptanceText>) => acceptanceText(...args).replace(/\s/g, " ");

  it("says when, in Bogotá, and who accepted for a minor", () => {
    expect(text("terms", { acceptedAt: "2027-01-04T03:32:00Z", guardian })).toBe(
      "Aceptados el 3 de enero de 2027 a las 10:32 p. m. · por el acudiente Carlos Ramírez (Padre)",
    );
  });

  it("an adult accepts for herself", () => {
    expect(text("data_policy", { acceptedAt: "2027-01-03T15:32:00Z", guardian: null })).toMatch(/^Aceptada el .* · por la deportista$/);
  });
});
