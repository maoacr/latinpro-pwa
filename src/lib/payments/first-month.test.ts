import { describe, expect, it } from "vitest";

import { everyMonth } from "./due-days";
import {
  type GroupMembership,
  firstMonthAttendance,
  firstMonthCharge,
  monthClassesLabel,
  proratedAmountCop,
  sessionsBetween,
} from "./first-month";

// Same groups, dates and results as supabase/tests/15_first_month_charge.sql.
const TT = [2, 4];
const MWF = [1, 3, 5];
const SUN = [7];
const SAT_TWICE = [6, 6];
const P8 = { priceCop: 180000, classesPerMonth: 8 };
const P12 = { priceCop: 245000, classesPerMonth: 12 };

const member = (weekdays: number[], fromDate: string, toDate: string | null = null): GroupMembership => ({
  weekdays,
  fromDate,
  toDate,
});

describe("price of the classes left (public.prorated_amount_cop)", () => {
  it.each([
    [180000, 8, 5, 112500],
    [245000, 12, 5, 102083],
    [200000, 12, 7, 116667],
    [100001, 2, 1, 50001],
    [180000, 8, 8, 180000],
    [180000, 8, 13, 180000],
  ])("%i / %i x %i = %i", (priceCop, classesPerMonth, classes, expected) => {
    expect(proratedAmountCop({ priceCop, classesPerMonth }, classes)).toBe(expected);
  });
});

describe("classes between two dates (public.group_sessions_between)", () => {
  it.each([
    [TT, "2031-01-06", "2031-01-31", 8],
    [MWF, "2031-01-06", "2031-01-31", 12],
    [TT, "2031-02-06", "2031-02-28", 7],
    [TT, "2031-02-01", "2031-02-28", 8],
    [TT, "2032-02-06", "2032-02-29", 6],
    [SUN, "2032-02-29", "2032-02-29", 1],
    [TT, "2031-04-06", "2031-04-30", 7],
    [MWF, "2031-04-30", "2031-04-30", 1],
    [TT, "2031-01-31", "2031-01-31", 0],
    [MWF, "2031-01-31", "2031-01-31", 1],
    [SAT_TWICE, "2031-01-06", "2031-01-31", 6],
    [[], "2031-01-06", "2031-01-31", 0],
    [TT, "2031-01-31", "2031-01-06", 0],
  ])("%j from %s to %s: %i", (weekdays, from, to, expected) => {
    expect(sessionsBetween(weekdays, from, to)).toBe(expected);
  });
});

describe("attendance of a month (public.first_month_attendance)", () => {
  it("counts from the join date to the end of the month", () => {
    expect(firstMonthAttendance([member(TT, "2031-01-16")], "2031-01-01")).toEqual({
      joinDate: "2031-01-16",
      inGroup: true,
      sessions: 5,
    });
  });

  it("counts each group for its own days after a change of group", () => {
    expect(
      firstMonthAttendance([member(TT, "2031-01-10", "2031-01-19"), member(MWF, "2031-01-20")], "2031-01-01"),
    ).toEqual({ joinDate: "2031-01-10", inGroup: true, sessions: 8 });
  });

  it("has no group without a membership or when every one ended", () => {
    expect(firstMonthAttendance([], "2031-01-01")).toEqual({ joinDate: null, inGroup: false, sessions: 0 });
    expect(firstMonthAttendance([member(TT, "2031-01-10", "2031-01-19")], "2031-01-01").inGroup).toBe(false);
  });
});

describe("first-month charge of a first plan (public.choose_plan_at)", () => {
  const charge = (now: string, memberships: GroupMembership[], plan = P8, rest = {}) =>
    firstMonthCharge(new Date(now), plan, { memberships, firstPlan: true, hasChargeThisMonth: false, hasAnyCharge: false, ...rest });
  const january = { period: "2031-01-01", planFrom: "2031-02-01" };
  const december = { period: "2030-12-01", classes: 3, amountCop: 67500 };

  it("charges the classes left when she joined after the due day", () => {
    expect(charge("2031-01-16T16:00:00Z", [member(TT, "2031-01-16")])).toEqual({ ...january, classes: 5, amountCop: 112500 });
    expect(charge("2031-01-06T16:00:00Z", [member(TT, "2031-01-06")], P12)).toEqual({ ...january, classes: 8, amountCop: 163333 });
  });

  it("is capped at the package", () => {
    expect(charge("2031-01-06T16:00:00Z", [member(MWF, "2031-01-06")])).toEqual({ ...january, classes: 8, amountCop: 180000 });
  });

  it("counts from the join date, not from the day she chooses", () => {
    expect(charge("2031-01-28T16:00:00Z", [member(TT, "2031-01-16")])).toEqual({ ...january, classes: 5, amountCop: 112500 });
  });

  it("uses the Bogotá day: 23:59 of day 5 pays the full plan, 00:00 of day 6 the classes left", () => {
    expect(charge("2031-01-06T04:59:59Z", [member(TT, "2031-01-05")])).toBeNull();
    expect(charge("2031-01-06T05:00:00Z", [member(TT, "2031-01-06")])).toEqual({ ...january, classes: 8, amountCop: 180000 });
  });

  it("charges the month she joined when she chooses in a later one (L64)", () => {
    const joined = [member(TT, "2030-12-20")];
    expect(charge("2031-01-12T16:00:00Z", joined)).toEqual({ ...december, planFrom: "2031-02-01" });
    expect(charge("2031-01-04T16:00:00Z", joined)).toEqual({ ...december, planFrom: "2031-01-01" });
    expect(charge("2031-01-12T16:00:00Z", [member(TT, "2030-12-20", "2031-01-07"), member(MWF, "2031-01-08")])).toEqual({
      ...december,
      planFrom: "2031-02-01",
    });
    expect(charge("2031-01-12T16:00:00Z", [member(TT, "2030-11-20")])).toEqual({
      ...december,
      period: "2030-11-01",
      planFrom: "2031-02-01",
    });
  });

  it("charges the full package of an earlier month she joined within the due days (L58, L64)", () => {
    expect(charge("2031-01-12T16:00:00Z", [member(TT, "2030-12-03")])).toEqual({
      period: "2030-12-01",
      classes: 8,
      amountCop: 180000,
      planFrom: "2031-02-01",
    });
  });

  it("counts with the last day to pay of the month she joined, not the one of today", () => {
    const joined = [member(TT, "2031-01-08")];
    const later = [...everyMonth(5), { fromMonth: "2031-02-01", lastDay: 10 }];
    const earlier = [...everyMonth(10), { fromMonth: "2031-02-01", lastDay: 5 }];
    expect(charge("2031-02-12T16:00:00Z", joined, P8, { dueDays: later })?.classes).toBe(7);
    expect(charge("2031-02-12T16:00:00Z", joined, P8, { dueDays: earlier })?.classes).toBe(8);
  });

  it.each([
    ["she joined within the due days", "2031-01-12T16:00:00Z", [member(TT, "2031-01-03")], {}],
    ["she left her group", "2031-01-12T16:00:00Z", [member(TT, "2030-12-20", "2030-12-31")], {}],
    ["no classes were left in an earlier month", "2031-01-12T16:00:00Z", [member(MWF, "2030-12-31")], {}],
    ["she joined earlier and has a charge", "2031-01-12T16:00:00Z", [member(TT, "2030-12-20")], { hasAnyCharge: true }],
    ["she has no group", "2031-01-12T16:00:00Z", [], {}],
    ["no classes are left", "2031-01-31T16:00:00Z", [member(TT, "2031-01-31")], {}],
    ["it is not her first plan", "2031-01-16T16:00:00Z", [member(TT, "2031-01-16")], { firstPlan: false }],
    ["the month already has a charge", "2031-01-16T16:00:00Z", [member(TT, "2031-01-16")], { hasChargeThisMonth: true, hasAnyCharge: true }],
    ["the due day is later", "2031-01-16T16:00:00Z", [member(TT, "2031-01-16")], { dueDays: everyMonth(16) }],
  ])("is null when %s", (_, now, memberships, rest) => {
    expect(charge(now, memberships, P8, rest)).toBeNull();
  });
});

describe("labels", () => {
  it("names the classes of the month", () => {
    expect(monthClassesLabel(5, "2031-01-01")).toBe("5 clases de enero");
    expect(monthClassesLabel(1, "2031-02-01")).toBe("1 clase de febrero");
  });
});
