import { describe, expect, it } from "vitest";

import { type Slot, bogotaWeekday, classesOn, isWeekday, scheduleLabel, slotsOverlap } from "./week";

const slot = (weekday: Slot["weekday"], startsAt: string, endsAt: string): Slot => ({
  weekday,
  startsAt,
  endsAt,
});

describe("bogotaWeekday", () => {
  it("uses the day in Bogotá, not in UTC", () => {
    // 03:00 UTC on Wednesday is still Tuesday 22:00 in Bogotá.
    expect(bogotaWeekday(new Date("2026-12-30T03:00:00Z"))).toBe(2);
    expect(bogotaWeekday(new Date("2026-12-30T05:00:00Z"))).toBe(3);
  });

  it("numbers Sunday as 7 (ISO)", () => {
    expect(bogotaWeekday(new Date("2027-01-03T12:00:00-05:00"))).toBe(7);
  });
});

describe("isWeekday", () => {
  it.each([0, 8, 1.5, Number.NaN])("rejects %s", (value) => expect(isWeekday(value)).toBe(false));
  it.each([1, 7])("accepts %s", (value) => expect(isWeekday(value)).toBe(true));
});

describe("slotsOverlap", () => {
  const base = slot(1, "16:00", "17:30");
  it.each([
    ["the same time", slot(1, "16:00", "17:30"), true],
    ["a partial overlap", slot(1, "17:00", "18:00"), true],
    ["one inside the other", slot(1, "16:30", "17:00"), true],
    ["back to back", slot(1, "17:30", "19:00"), false],
    ["another day", slot(2, "16:00", "17:30"), false],
  ] as const)("%s", (_, other, expected) => {
    expect(slotsOverlap(base, other)).toBe(expected);
    expect(slotsOverlap(other, base)).toBe(expected);
  });
});

describe("classesOn", () => {
  it("lists the classes of the day by start time, then by group name", () => {
    const groups = [
      { name: "B", slots: [slot(1, "16:00", "17:00"), slot(3, "08:00", "09:00")] },
      { name: "A", slots: [slot(1, "16:00", "17:00")] },
      { name: "C", slots: [slot(1, "09:00", "10:00"), slot(1, "18:00", "19:00")] },
    ];
    expect(classesOn(groups, 1).map((entry) => `${entry.slot.startsAt} ${entry.group.name}`)).toEqual([
      "09:00 C",
      "16:00 A",
      "16:00 B",
      "18:00 C",
    ]);
    expect(classesOn(groups, 7)).toEqual([]);
  });
});

describe("scheduleLabel", () => {
  it("joins the days with the same start time, as the profile artboard writes it", () => {
    expect(scheduleLabel([slot(4, "16:00", "17:30"), slot(2, "16:00", "17:30")])).toBe("Martes y jueves · 16:00");
    expect(
      scheduleLabel([slot(1, "16:00", "17:00"), slot(3, "16:00", "17:00"), slot(5, "16:00", "17:00"), slot(6, "09:00", "10:00")]),
    ).toBe("Lunes, miércoles y viernes · 16:00, sábado · 09:00");
    expect(scheduleLabel([])).toBe("");
  });
});
