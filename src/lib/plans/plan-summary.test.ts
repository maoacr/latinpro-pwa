import { describe, expect, it } from "vitest";

import { type PlanSelection, summarizePlan } from "./plan-summary";

const MONTH = "2026-12-01";
const prices = { unitPriceCop: 45000, tiers: [{ id: "t4", quantity: 4, priceCop: 160000, active: true }] };

const training = { discipline: "Gimnasia artística", hasLevels: true, modality: "competitive", level: 2 } as const;

function selection(effectiveMonth: string, overrides: Partial<PlanSelection> = {}): PlanSelection {
  return {
    packageId: `p-${effectiveMonth}`,
    personalizedQty: 0,
    effectiveMonth,
    package: { name: `Paquete ${effectiveMonth}`, active: true, priceCop: 180000, training },
    ...overrides,
  };
}

describe("summarizePlan (ADR-0013)", () => {
  it("has no plan at all before her first choice", () => {
    expect(summarizePlan({ month: MONTH, selections: [], charge: null, prices })).toEqual({
      month: MONTH,
      current: null,
      monthTotalCop: null,
      nextTotalCop: null,
      charged: false,
      monthClasses: null,
      scheduled: null,
    });
  });

  it("carries the latest selection over and prices it with the personalized classes", () => {
    const summary = summarizePlan({
      month: MONTH,
      selections: [selection("2026-09-01"), selection("2026-10-01", { personalizedQty: 4 })],
      charge: null,
      prices,
    });
    expect(summary.current).toMatchObject({ packageId: "p-2026-10-01", personalizedQty: 4, active: true, training });
    expect(summary).toMatchObject({ monthTotalCop: 340000, charged: false, scheduled: null });
  });

  it("separates the plan of the month from the nearest later one, in any order", () => {
    const summary = summarizePlan({
      month: MONTH,
      selections: [selection("2027-02-01"), selection("2027-01-01"), selection("2026-12-01")],
      charge: null,
      prices,
    });
    expect(summary.current?.packageId).toBe("p-2026-12-01");
    expect(summary.scheduled?.packageId).toBe("p-2027-01-01");
  });

  it("uses the frozen total of the charge over the current prices", () => {
    const summary = summarizePlan({
      month: MONTH,
      selections: [selection("2026-12-01")],
      charge: { totalCop: 150000, packageName: "Paquete", classesIncluded: null },
      prices,
    });
    expect(summary).toMatchObject({ monthTotalCop: 150000, charged: true });
    expect(summary.current?.totalCop).toBe(180000);
  });

  it("says what she pays next when a price changed after this month was charged (L93)", () => {
    const charge = { totalCop: 340000, packageName: "Paquete", classesIncluded: null };
    const selections = [selection("2026-12-01", { personalizedQty: 4 })];
    const withPrices = (tiers: typeof prices.tiers, extra: Partial<Parameters<typeof summarizePlan>[0]> = {}) =>
      summarizePlan({ month: MONTH, selections, charge, prices: { unitPriceCop: 45000, tiers }, ...extra });

    expect(withPrices(prices.tiers).nextTotalCop).toBeNull();
    // Her bundle was taken away: 4 classes one by one.
    expect(withPrices([])).toMatchObject({ monthTotalCop: 340000, nextTotalCop: 360000 });
    // Not charged yet, or with a change on its way: that amount is already on the screen.
    expect(withPrices([], { charge: null }).nextTotalCop).toBeNull();
    expect(withPrices([], { selections: [...selections, selection("2027-01-01")] }).nextTotalCop).toBeNull();
    // The month she joined is another amount, not another price.
    expect(withPrices([], { charge: { ...charge, classesIncluded: 5 } }).nextTotalCop).toBeNull();
  });

  it("keeps her first-month charge when the first plan starts next month (ADR-0037 L59)", () => {
    const summary = summarizePlan({
      month: MONTH,
      selections: [selection("2027-01-01")],
      charge: { totalCop: 60000, packageName: null, classesIncluded: 5 },
      prices,
    });
    expect(summary).toMatchObject({ current: null, monthTotalCop: 60000, monthClasses: 5 });
    expect(summary.scheduled?.effectiveMonth).toBe("2027-01-01");
  });

  it("marks a deactivated package that is still in force", () => {
    const old = selection("2026-10-01");
    const summary = summarizePlan({
      month: MONTH,
      selections: [{ ...old, package: { ...old.package!, active: false } }],
      charge: null,
      prices,
    });
    expect(summary.current).toMatchObject({ name: "Paquete 2026-10-01", active: false, totalCop: 180000 });
  });

  it("names a package the reader cannot see after the charge", () => {
    const hidden = selection("2026-10-01", { package: null });
    const charge = { totalCop: 180000, packageName: "Paquete de 8 clases", classesIncluded: null };
    expect(summarizePlan({ month: MONTH, selections: [hidden], charge, prices }).current).toMatchObject({
      name: "Paquete de 8 clases",
      training: null,
      totalCop: null,
    });
    expect(summarizePlan({ month: MONTH, selections: [hidden], charge: null, prices }).current?.name).toBeNull();
  });
});
