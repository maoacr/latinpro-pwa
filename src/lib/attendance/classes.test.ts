import { describe, expect, it } from "vitest";

import { makeClass } from "@/components/attendance/testing";

import {
  boardRange,
  classKey,
  classScope,
  classState,
  coachDates,
  hoursOn,
  inPeriod,
  markWindow,
  percent,
  summarize,
} from "./classes";
import { addDays, bogotaDate, dayLabel, isoWeekday, longDay, mondayOf } from "./dates";

const TODAY = "2026-12-30"; // Wednesday

describe("dates in Bogotá", () => {
  it("takes the day of the academy, not the one of UTC or the device", () => {
    expect(bogotaDate(new Date("2026-12-31T03:30:00Z"))).toBe("2026-12-30");
    expect(bogotaDate(new Date("2026-12-31T05:00:00Z"))).toBe("2026-12-31");
  });

  it("moves across months and years, and finds the Monday of the week", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(mondayOf(TODAY)).toBe("2026-12-28");
    expect(mondayOf("2027-01-03")).toBe("2026-12-28");
    expect(isoWeekday("2027-01-03")).toBe(7);
  });

  it("names the days as the design does", () => {
    expect([TODAY, "2026-12-29", "2026-12-28"].map((date) => dayLabel(date, TODAY))).toEqual(["Hoy", "Ayer", "Lun 28"]);
    expect(longDay("2026-01-12")).toBe("Lunes 12 de enero");
  });
});

describe("classes", () => {
  it("identifies a class by group, date and time", () => {
    expect(classKey({ groupId: "g", date: TODAY, startsAt: "16:00" })).toBe("g_2026-12-30_1600");
  });

  it("counts who came; a class is recorded once nobody is left unmarked", () => {
    const athletes = [{ status: "present" }, { status: "absent" }, { status: null }] as const;
    expect(summarize(athletes)).toEqual({ total: 3, present: 1, absent: 1, marked: 2 });
    expect(classState(athletes)).toBe("pending");
    expect(classState(athletes.slice(0, 2))).toBe("recorded");
    expect(classState([])).toBe("empty");
  });

  it("rounds the percentage and has none without anything to count", () => {
    expect(percent(11, 12)).toBe(92);
    expect(percent(0, 0)).toBeNull();
  });

  it("does not repeat a level that already is the name of the group", () => {
    expect(classScope(makeClass())).toBe("Nivel 2");
    expect(classScope(makeClass({ groupName: "Nivel 2" }))).toBeNull();
  });
});

describe("when a class can be marked", () => {
  it("a coach has the day of the class and six more", () => {
    expect(markWindow("2026-12-31", TODAY, 7)).toBe("future");
    expect(markWindow(TODAY, TODAY, 7)).toBe("open");
    expect(markWindow("2026-12-24", TODAY, 7)).toBe("open");
    expect(markWindow("2026-12-23", TODAY, 7)).toBe("closed");
  });

  it("the admin has no limit, except the future", () => {
    expect(markWindow("2026-01-01", TODAY, null)).toBe("open");
    expect(markWindow("2026-12-31", TODAY, null)).toBe("future");
  });

  it("offers today and the past days with classes, newest first", () => {
    const on = (date: string) => ({ groupId: "g", date, startsAt: "16:00" });
    const classes = [on("2026-12-23"), on("2026-12-25"), on("2026-12-28"), on("2026-12-28"), on("2027-01-01")];
    expect(coachDates(classes, TODAY, 7)).toEqual([TODAY, "2026-12-28", "2026-12-25"]);
  });

  it("loads the days a coach can mark, within the limit of the database", () => {
    expect(boardRange(TODAY)).toEqual({ from: "2026-12-24", to: "2027-01-05" });
    expect(boardRange(TODAY, 2).from).toBe("2026-12-24");
    expect(boardRange(TODAY, 10).from).toBe("2026-12-21");
    expect(boardRange(TODAY, 31).from).toBe("2026-12-05");
  });
});

describe("lists", () => {
  it("puts the classes of the same hours together, in order (L65)", () => {
    const early = makeClass({ groupId: "a", startsAt: "15:30", endsAt: "17:30" });
    const same = makeClass({ groupId: "b", startsAt: "15:30", endsAt: "17:30" });
    const late = makeClass({ groupId: "c", startsAt: "17:30", endsAt: "19:30" });
    const other = makeClass({ groupId: "d", date: "2026-12-29" });
    expect(hoursOn([late, early, other, same], TODAY).map((hour) => hour.classes.map(({ groupId }) => groupId))).toEqual([
      ["a", "b"],
      ["c"],
    ]);
  });

  it("'Esta semana' goes from Monday to today", () => {
    const dates = ["2026-12-27", "2026-12-28", "2026-12-29", TODAY, "2026-12-31"];
    expect(dates.filter((date) => inPeriod(date, "week", TODAY))).toEqual(["2026-12-28", "2026-12-29", TODAY]);
    expect(dates.filter((date) => inPeriod(date, "yesterday", TODAY))).toEqual(["2026-12-29"]);
    expect(dates.filter((date) => inPeriod(date, "today", TODAY))).toEqual([TODAY]);
  });
});
