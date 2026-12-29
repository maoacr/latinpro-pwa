import { describe, expect, it } from "vitest";

import { addMonths, bogotaMonth, isMonth, planChangeEffectiveMonth, toMonth } from "./month";

describe("payments month math (America/Bogota, first-of-month periods)", () => {
  it("uses the Bogotá month, not the UTC one", () => {
    // 03:00 UTC on Feb 1 is still Jan 31 in Bogotá (UTC-5).
    expect(bogotaMonth(new Date("2030-02-01T03:00:00Z"))).toBe("2030-01-01");
    // 05:05 UTC on day 1 = 00:05 Bogotá: the monthly charge job already sees the new month.
    expect(bogotaMonth(new Date("2030-02-01T05:05:00Z"))).toBe("2030-02-01");
  });

  it("validates first-of-month periods", () => {
    expect(isMonth("2030-01-01")).toBe(true);
    expect(isMonth("2030-01-15")).toBe(false);
    expect(isMonth("2030-13-01")).toBe(false);
    expect(isMonth("2030-1-01")).toBe(false);
  });

  it("truncates a date to its month", () => {
    expect(toMonth("2030-03-15")).toBe("2030-03-01");
  });

  it("adds months across year boundaries", () => {
    expect(addMonths("2030-12-01", 1)).toBe("2031-01-01");
    expect(addMonths("2030-01-01", -1)).toBe("2029-12-01");
    expect(addMonths("2030-01-01", 14)).toBe("2031-03-01");
  });

  it("applies an athlete's plan change from next month; a first plan from the current month", () => {
    const now = new Date("2030-05-20T15:00:00Z");
    expect(planChangeEffectiveMonth(now, true)).toBe("2030-06-01");
    expect(planChangeEffectiveMonth(now, false)).toBe("2030-05-01");
  });
});
