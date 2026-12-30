import { describe, expect, it } from "vitest";

import { boughtCredits, type CreditEntry, creditBalance } from "./credits";

const e = (period: string, kind: CreditEntry["kind"], quantity: number): CreditEntry => ({
  period,
  kind,
  quantity,
});

describe("bought credits (written only when the payment is confirmed)", () => {
  const charge = { period: "2031-01-01", personalizedQty: 4 };

  it("gives no credits while the payment is pending or to confirm", () => {
    expect(boughtCredits(charge, "pending")).toBeNull();
    expect(boughtCredits(charge, "to_confirm")).toBeNull();
  });

  it("gives the charge's quantity for the charge month once confirmed", () => {
    expect(boughtCredits(charge, "confirmed")).toEqual({
      period: "2031-01-01",
      kind: "purchased",
      quantity: 4,
    });
  });

  it("gives nothing for a charge without personalized classes", () => {
    expect(boughtCredits({ period: "2031-01-01", personalizedQty: 0 }, "confirmed")).toBeNull();
  });
});

describe("personalized credits (bought = scheduled + available)", () => {
  it("is empty without entries", () => {
    expect(creditBalance([], "2031-01-01")).toEqual({
      period: "2031-01-01",
      purchased: 0,
      scheduled: 0,
      returned: 0,
      absenceLost: 0,
      carriedIn: 0,
      available: 0,
    });
  });

  it("subtracts scheduled classes from purchased credits", () => {
    const entries = [e("2031-01-01", "purchased", 4), e("2031-01-01", "scheduled", 3)];
    expect(creditBalance(entries, "2031-01-01").available).toBe(1);
  });

  it("loses unused purchased credits at month close", () => {
    const entries = [e("2031-01-01", "purchased", 4), e("2031-01-01", "scheduled", 3)];
    expect(creditBalance(entries, "2031-02-01").available).toBe(0);
  });

  it("keeps a credit returned by a cancellation usable in the same or the next month only", () => {
    const entries = [
      e("2031-01-01", "purchased", 4),
      e("2031-01-01", "scheduled", 4),
      e("2031-01-01", "returned", 1),
    ];
    expect(creditBalance(entries, "2031-01-01")).toMatchObject({ returned: 1, available: 1 });
    expect(creditBalance(entries, "2031-02-01")).toMatchObject({ carriedIn: 1, available: 1 });
    expect(creditBalance(entries, "2031-03-01")).toMatchObject({ carriedIn: 0, available: 0 });
  });

  it("uses the carried-over credit when it is rescheduled next month", () => {
    const entries = [
      e("2031-01-01", "purchased", 4),
      e("2031-01-01", "scheduled", 4),
      e("2031-01-01", "returned", 1),
      e("2031-02-01", "purchased", 2),
      e("2031-02-01", "scheduled", 1),
    ];
    // The carried credit expires first, so it is used before February's purchase.
    expect(creditBalance(entries, "2031-02-01")).toMatchObject({ carriedIn: 1, available: 2 });
    expect(creditBalance(entries, "2031-03-01").available).toBe(0);
  });

  it("does not carry a returned credit that was rescheduled in the same month", () => {
    const entries = [
      e("2032-01-01", "purchased", 2),
      e("2032-01-01", "scheduled", 2),
      e("2032-01-01", "returned", 1),
      e("2032-01-01", "scheduled", 1),
    ];
    expect(creditBalance(entries, "2032-01-01").available).toBe(0);
    expect(creditBalance(entries, "2032-02-01").carriedIn).toBe(0);
  });

  it("does not return a credit lost to absence", () => {
    const entries = [
      e("2031-01-01", "purchased", 2),
      e("2031-01-01", "scheduled", 2),
      e("2031-01-01", "absence_lost", 1),
    ];
    expect(creditBalance(entries, "2031-01-01")).toMatchObject({ absenceLost: 1, available: 0 });
  });

  it("frees the credit of a class she cancels herself, only for its own month (ADR-0038)", () => {
    const entries = [
      e("2031-01-01", "purchased", 2),
      e("2031-01-01", "scheduled", 2),
      e("2031-01-01", "released", 1),
    ];
    expect(creditBalance(entries, "2031-01-01")).toMatchObject({ scheduled: 1, available: 1 });
    expect(creditBalance(entries, "2031-02-01").available).toBe(0);
  });
});
