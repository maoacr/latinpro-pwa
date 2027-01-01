import { describe, expect, it } from "vitest";

import { everyMonth, lastDayToPay } from "./due-days";

// Same cases as supabase/tests/37_academy_rules.sql.
describe("lastDayToPay (public.payment_due_day)", () => {
  const dueDays = [{ fromMonth: "2032-03-01", lastDay: 3 }, ...everyMonth(5), { fromMonth: "2032-02-01", lastDay: 10 }];

  it.each([
    ["2020-02-01", 5],
    ["2032-01-01", 5],
    ["2032-02-01", 10],
    ["2032-03-01", 3],
    ["2032-04-01", 3],
  ])("%s: day %i", (month, day) => {
    expect(lastDayToPay(dueDays, month)).toBe(day);
  });

  it("is day 5 with nothing stored", () => {
    expect(lastDayToPay([], "2032-01-01")).toBe(5);
  });
});
