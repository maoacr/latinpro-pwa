import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { everyMonth } from "@/lib/payments/due-days";

import { type FirstMonthData, firstMonthContext } from "./first-month-data";

describe("firstMonthContext", () => {
  const membership = (levels: number[], recreational: boolean, fromDate: string) => ({
    fromDate, toDate: null, weekdays: [1, 3], group: { discipline_id: "gym", levels, recreational },
  });
  const data = {
    memberships: [membership([2, 3], false, "2026-12-07"), membership([], true, "2026-12-09")],
    firstPlan: true,
    hasChargeThisMonth: false,
    hasAnyCharge: false,
    dueDays: everyMonth(5),
  } satisfies FirstMonthData;
  const joined = (modality: "competitive" | "recreational", level: number | null) =>
    firstMonthContext(data, { discipline_id: "gym", modality, level }).memberships.map(({ fromDate }) => fromDate);

  it("counts, for each package, the groups that admit its level (L84)", () => {
    expect(joined("competitive", 2)).toEqual(["2026-12-07"]);
    expect(joined("competitive", 3)).toEqual(["2026-12-07"]);
    expect(joined("recreational", null)).toEqual(["2026-12-09"]);
    expect(joined("competitive", 4)).toEqual([]);
  });
});
