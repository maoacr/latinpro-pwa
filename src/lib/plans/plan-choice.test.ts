import { describe, expect, it } from "vitest";

import {
  PERSONALIZED_MAX,
  appliesFromLabel,
  formatCop,
  levelLabel,
  monthName,
  monthTotalCop,
  parsePlanChoice,
  planChangeStep,
} from "./plan-choice";

const tiers = [
  { id: "t4", quantity: 4, priceCop: 160000, active: true },
  { id: "t6", quantity: 6, priceCop: 200000, active: false },
];
const PACKAGE_ID = "6f1c2a4e-8b3d-4c5e-9f7a-1b2c3d4e5f60";

describe("month total of a plan choice (ADR-0013, ADR-0037 L57)", () => {
  it("is the package price without personalized classes", () => {
    expect(
      monthTotalCop({ packagePriceCop: 180000, personalized: false, quantity: 4, unitPriceCop: 45000, tiers }),
    ).toBe(180000);
  });

  it("adds unit price x quantity when no active tier has exactly that quantity", () => {
    expect(
      monthTotalCop({ packagePriceCop: 180000, personalized: true, quantity: 3, unitPriceCop: 45000, tiers }),
    ).toBe(315000);
    expect(
      monthTotalCop({ packagePriceCop: 180000, personalized: true, quantity: 6, unitPriceCop: 45000, tiers }),
    ).toBe(450000);
  });

  it("adds the tier price when an active tier has exactly that quantity", () => {
    expect(
      monthTotalCop({ packagePriceCop: 180000, personalized: true, quantity: 4, unitPriceCop: 45000, tiers }),
    ).toBe(340000);
  });

  it("is null without a package", () => {
    expect(monthTotalCop({ packagePriceCop: null, personalized: true, quantity: 2, unitPriceCop: 45000, tiers })).toBe(
      null,
    );
  });
});

describe("plan choice parsing (server side)", () => {
  it("keeps the package and the personalized quantity only when the toggle is on", () => {
    expect(parsePlanChoice({ packageId: PACKAGE_ID, personalized: true, quantity: 3 })).toEqual({
      success: true,
      data: { packageId: PACKAGE_ID, personalizedQty: 3 },
    });
    expect(parsePlanChoice({ packageId: PACKAGE_ID, personalized: false, quantity: 3 })).toEqual({
      success: true,
      data: { packageId: PACKAGE_ID, personalizedQty: 0 },
    });
  });

  it("requires a package", () => {
    expect(parsePlanChoice({ packageId: "", personalized: false, quantity: 1 })).toEqual({
      success: false,
      error: "package_required",
    });
  });

  it("rejects a malformed package id or a quantity out of 1..max", () => {
    for (const values of [
      { packageId: "x", personalized: false, quantity: 1 },
      { packageId: PACKAGE_ID, personalized: true, quantity: 0 },
      { packageId: PACKAGE_ID, personalized: true, quantity: 1.5 },
      { packageId: PACKAGE_ID, personalized: true, quantity: PERSONALIZED_MAX + 1 },
      null,
    ]) {
      expect(parsePlanChoice(values)).toEqual({ success: false, error: "invalid" });
    }
  });
});

describe("plan change step from Mi plan (direct change, ADR-0036)", () => {
  const current = { packageId: "a", personalizedQty: 0 };
  const scheduled = { packageId: "b", personalizedQty: 2 };

  it("schedules a different plan for next month", () => {
    expect(planChangeStep({ current, scheduled: null, choice: { packageId: "b", personalizedQty: 0 } })).toBe("choose");
    expect(planChangeStep({ current, scheduled, choice: { packageId: "a", personalizedQty: 1 } })).toBe("choose");
  });

  it("cancels the scheduled change when she picks her current plan again", () => {
    expect(planChangeStep({ current, scheduled, choice: { packageId: "a", personalizedQty: 0 } })).toBe("cancel");
  });

  it("does nothing when she keeps her current plan and nothing is scheduled", () => {
    expect(planChangeStep({ current, scheduled: null, choice: { packageId: "a", personalizedQty: 0 } })).toBe("none");
  });

  it("chooses when she has no plan in force", () => {
    expect(planChangeStep({ current: null, scheduled: null, choice: { packageId: "a", personalizedQty: 0 } })).toBe(
      "choose",
    );
  });
});

describe("labels", () => {
  it("writes COP amounts like the design", () => {
    expect(formatCop(245000)).toBe("$245.000 COP");
  });

  it("names the level of the package", () => {
    expect(levelLabel("competitive", 2)).toBe("Nivel 2");
    expect(levelLabel("recreational", null)).toBe("Recreativo");
  });

  it("names the month a change applies from", () => {
    expect(monthName("2027-02-01")).toBe("febrero");
    expect(appliesFromLabel("2027-02-01")).toBe("Aplica desde el 1 de febrero");
  });
});
