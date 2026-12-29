import { describe, expect, it } from "vitest";

import { validateManualCharge } from "./charges";

describe("manual first-month charge (ADR-0037 L58), same checks as create_manual_first_month_charge", () => {
  const valid = { period: "2031-05-01", classesIncluded: 5, amountCop: 90000 };

  it("accepts classes and amount set by the admin for a month", () => {
    expect(validateManualCharge(valid)).toBeNull();
    expect(validateManualCharge({ ...valid, note: "Ingresó el 10", groupId: "g1" })).toBeNull();
  });

  it("requires the period to be the first day of a month", () => {
    expect(validateManualCharge({ ...valid, period: "2031-05-10" })).toBe("invalid_period");
  });

  it("requires a positive whole number of classes", () => {
    expect(validateManualCharge({ ...valid, classesIncluded: 0 })).toBe("classes_required");
    expect(validateManualCharge({ ...valid, classesIncluded: 2.5 })).toBe("classes_required");
  });

  it("requires a positive whole amount in COP", () => {
    expect(validateManualCharge({ ...valid, amountCop: 0 })).toBe("amount_required");
    expect(validateManualCharge({ ...valid, amountCop: -1 })).toBe("amount_required");
  });

  it("checks in the SQL order: period, classes, amount", () => {
    expect(validateManualCharge({ period: "2031-05-10", classesIncluded: 0, amountCop: 0 })).toBe("invalid_period");
    expect(validateManualCharge({ ...valid, classesIncluded: 0, amountCop: 0 })).toBe("classes_required");
  });
});
