import { describe, expect, it } from "vitest";

import { CHARGE_MESSAGES, adjustmentText, parseChargeForm } from "./charge-form";

const values = { classes: "4", amount: "90000", reason: " Festivo el 23 " };

describe("first-month charge form (ADR-0037 L58, L59)", () => {
  it("reads classes, whole pesos and the trimmed reason", () => {
    expect(parseChargeForm(values)).toEqual({
      ok: true,
      data: { classes: 4, amountCop: 90000, reason: "Festivo el 23" },
    });
  });

  it.each([
    [{ classes: "" }, { classes: CHARGE_MESSAGES.classes }],
    [{ classes: "0" }, { classes: CHARGE_MESSAGES.classes }],
    [{ classes: "2.5" }, { classes: CHARGE_MESSAGES.classes }],
    [{ classes: "100" }, { classes: CHARGE_MESSAGES.classes }],
    [{ amount: "90.000" }, { amount: CHARGE_MESSAGES.amount }],
    [{ amount: "0" }, { amount: CHARGE_MESSAGES.amount }],
    [{ amount: "-5" }, { amount: CHARGE_MESSAGES.amount }],
    [{ amount: "12345678901" }, { amount: CHARGE_MESSAGES.amount }],
    [{ reason: "  " }, { reason: CHARGE_MESSAGES.reasonRequired }],
    [{ reason: "x".repeat(501) }, { reason: CHARGE_MESSAGES.reasonTooLong }],
  ])("refuses %j", (change, errors) => {
    expect(parseChargeForm({ ...values, ...change })).toEqual({ ok: false, errors });
  });

  it("refuses anything that is not the form", () => {
    for (const input of [null, "x", {}, { classes: 4 }]) expect(parseChargeForm(input).ok).toBe(false);
  });

  it("writes an adjustment with before, after and reason", () => {
    expect(
      adjustmentText({
        previousClasses: 5,
        previousTotalCop: 112500,
        newClasses: 1,
        newTotalCop: 22500,
        reason: "Festivo",
      }),
    ).toBe("Ajustado de 5 clases por $112.500 a 1 clase por $22.500. Motivo: Festivo");
  });
});
