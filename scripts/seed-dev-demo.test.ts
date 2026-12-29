import { describe, expect, it } from "vitest";

import { DEMO_ATHLETES, parseSeedArgs, targetError } from "./seed-dev-demo-lib";

describe("seed-dev-demo target guard (never production by accident)", () => {
  it("requires --project-ref unless the target is a local Supabase", () => {
    expect(parseSeedArgs([])).toEqual({ projectRef: null, dryRun: false });
    expect(parseSeedArgs(["--project-ref", "abcd1234", "--dry-run"])).toEqual({ projectRef: "abcd1234", dryRun: true });
    expect(targetError("http://127.0.0.1:54321", null)).toBeNull();
    expect(targetError("https://abcd1234.supabase.co", null)).toBe(
      "Indica --project-ref con la referencia del proyecto de desarrollo.",
    );
  });

  it("refuses a URL that is not the given project", () => {
    expect(targetError("https://abcd1234.supabase.co", "abcd1234")).toBeNull();
    expect(targetError("https://prodref99.supabase.co", "abcd1234")).toBe(
      "La URL configurada (prodref99.supabase.co) no es el proyecto abcd1234.",
    );
  });

  it("refuses an argument without its value", () => {
    expect(() => parseSeedArgs(["--project-ref"])).toThrow("--project-ref necesita un valor.");
    expect(() => parseSeedArgs(["--otra"])).toThrow("Argumento desconocido: --otra");
  });
});

describe("demo data", () => {
  it("covers pending (overdue after the due day) and to-confirm payments, competitive and recreational", () => {
    expect(DEMO_ATHLETES.map((athlete) => athlete.scenario)).toEqual(["pending", "to_confirm", "pending"]);
    for (const athlete of DEMO_ATHLETES) {
      expect(athlete.username).toMatch(/^demo[a-z]+$/);
      expect(athlete.docNumber).toMatch(/^\d{10}$/);
    }
  });
});
