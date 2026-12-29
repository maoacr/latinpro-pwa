import { describe, expect, it } from "vitest";

import { computeCharge, personalizedPrice } from "./pricing";

const tiers = [
  { id: "t4", quantity: 4, priceCop: 160000, active: true },
  { id: "t6", quantity: 6, priceCop: 200000, active: false },
];

describe("monthly charge pricing (prices frozen when the charge is created)", () => {
  it("charges nothing for zero personalized classes", () => {
    expect(personalizedPrice(0, 45000, tiers)).toEqual({ amountCop: 0, tierId: null });
  });

  it("uses an active tier with exactly that quantity", () => {
    expect(personalizedPrice(4, 45000, tiers)).toEqual({ amountCop: 160000, tierId: "t4" });
  });

  it("uses unit price x quantity otherwise (no combination of tiers)", () => {
    expect(personalizedPrice(3, 45000, tiers)).toEqual({ amountCop: 135000, tierId: null });
    expect(personalizedPrice(5, 45000, tiers)).toEqual({ amountCop: 225000, tierId: null });
  });

  it("ignores inactive tiers", () => {
    expect(personalizedPrice(6, 50000, tiers)).toEqual({ amountCop: 300000, tierId: null });
  });

  it("rejects a negative or fractional quantity", () => {
    expect(() => personalizedPrice(-1, 45000, tiers)).toThrow();
    expect(() => personalizedPrice(1.5, 45000, tiers)).toThrow();
  });

  it("totals package price plus personalized amount", () => {
    expect(
      computeCharge({ packagePriceCop: 200000, personalizedQty: 4, unitPriceCop: 45000, tiers }),
    ).toEqual({ personalizedAmountCop: 160000, tierId: "t4", totalCop: 360000 });
    expect(
      computeCharge({ packagePriceCop: 150000, personalizedQty: 0, unitPriceCop: 45000, tiers }),
    ).toEqual({ personalizedAmountCop: 0, tierId: null, totalCop: 150000 });
  });
});
