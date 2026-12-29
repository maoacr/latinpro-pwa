import { describe, expect, it } from "vitest";

import { addMonths, bogotaDay, bogotaMonth, FIRST_PLAN_LAST_DAY, isMonth, planChoiceTiming, toMonth } from "./month";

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

  it("uses the Bogotá day of the month", () => {
    expect(bogotaDay(new Date("2031-05-06T04:30:00Z"))).toBe(5);
    expect(bogotaDay(new Date("2031-05-06T05:10:00Z"))).toBe(6);
  });

  it("applies a first plan chosen on days 1-5 to the current month and charges it now (ADR-0037 L58)", () => {
    // May 5 at 23:30 Bogotá.
    expect(planChoiceTiming(new Date("2031-05-06T04:30:00Z"), { firstPlan: true, hasChargeThisMonth: false })).toEqual({
      effectiveMonth: "2031-05-01",
      chargeNow: true,
    });
    expect(planChoiceTiming(new Date("2031-05-01T05:00:00Z"), { firstPlan: true, hasChargeThisMonth: false })).toEqual({
      effectiveMonth: "2031-05-01",
      chargeNow: true,
    });
  });

  it("applies a first plan chosen after day 5 from next month (first charge on day 1)", () => {
    // May 6 at 00:10 Bogotá.
    expect(planChoiceTiming(new Date("2031-05-06T05:10:00Z"), { firstPlan: true, hasChargeThisMonth: false })).toEqual({
      effectiveMonth: "2031-06-01",
      chargeNow: false,
    });
  });

  it("uses the configured payment_due_end_day as the first-plan cutoff (ADR-0036)", () => {
    // May 5 at 23:30 Bogotá with the setting at 4: next month.
    expect(
      planChoiceTiming(new Date("2031-05-06T04:30:00Z"), {
        firstPlan: true,
        hasChargeThisMonth: false,
        paymentDueEndDay: 4,
      }),
    ).toEqual({ effectiveMonth: "2031-06-01", chargeNow: false });
    // May 6 at 00:10 Bogotá with the setting at 7: still the current month.
    expect(
      planChoiceTiming(new Date("2031-05-06T05:10:00Z"), {
        firstPlan: true,
        hasChargeThisMonth: false,
        paymentDueEndDay: 7,
      }),
    ).toEqual({ effectiveMonth: "2031-05-01", chargeNow: true });
  });

  it("falls back to day 5 when the setting is missing", () => {
    expect(FIRST_PLAN_LAST_DAY).toBe(5);
    expect(
      planChoiceTiming(new Date("2031-05-06T04:30:00Z"), {
        firstPlan: true,
        hasChargeThisMonth: false,
        paymentDueEndDay: null,
      }),
    ).toEqual({ effectiveMonth: "2031-05-01", chargeNow: true });
  });

  it("applies a first plan from next month when the month already has a charge (manual first month)", () => {
    expect(planChoiceTiming(new Date("2031-05-03T17:00:00Z"), { firstPlan: true, hasChargeThisMonth: true })).toEqual({
      effectiveMonth: "2031-06-01",
      chargeNow: false,
    });
  });

  it("applies a first plan chosen later to this month when she joined on the due days (L58)", () => {
    const choice = { firstPlan: true, hasChargeThisMonth: false };
    const now = new Date("2031-05-12T17:00:00Z");
    const thisMonth = { effectiveMonth: "2031-05-01", chargeNow: true };
    const nextMonth = { effectiveMonth: "2031-06-01", chargeNow: false };
    expect(planChoiceTiming(now, { ...choice, joinDate: "2031-05-05" })).toEqual(thisMonth);
    expect(planChoiceTiming(now, { ...choice, joinDate: "2031-05-06" })).toEqual(nextMonth);
    expect(planChoiceTiming(now, { ...choice, joinDate: "2031-04-03" })).toEqual(nextMonth);
    expect(planChoiceTiming(now, { ...choice, joinDate: null })).toEqual(nextMonth);
  });

  it("applies every later plan change from next month", () => {
    expect(planChoiceTiming(new Date("2031-05-03T17:00:00Z"), { firstPlan: false, hasChargeThisMonth: false })).toEqual({
      effectiveMonth: "2031-06-01",
      chargeNow: false,
    });
    // Dec 31 at 23:00 Bogotá is already Jan 1 in UTC: still January next.
    expect(planChoiceTiming(new Date("2031-01-01T04:00:00Z"), { firstPlan: false, hasChargeThisMonth: false })).toEqual({
      effectiveMonth: "2031-01-01",
      chargeNow: false,
    });
  });
});
