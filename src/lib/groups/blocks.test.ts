import { describe, expect, it } from "vitest";

import { blockSummary, blocksOn, groupsByCoach, timeRange } from "./blocks";
import type { Slot, Weekday } from "./week";

const slots = (days: Weekday[], startsAt: string, endsAt: string): Slot[] =>
  days.map((weekday) => ({ weekday, startsAt, endsAt }));

const group = (name: string, level: number | null, times: Slot[], coachName = "Laura Pérez") => ({
  id: name,
  name,
  level,
  coachId: coachName,
  coachName,
  slots: times,
});

const early = slots([1, 3, 5], "15:30", "17:30");
const late = slots([1, 3, 5], "17:30", "19:30");

// The timetable the owner dictated (L65).
const ACADEMY = [
  group("Recreativo", null, early),
  group("Nivel 5", 5, early, "Ana Díaz"),
  group("Nivel 2", 2, early),
  group("Nivel 1 avanzado", 1, late),
  group("Nivel 1 novato", 1, early),
  group("Prenivel", 0, [...slots([2, 4], "16:00", "18:00"), ...slots([6], "10:00", "12:00")]),
  group("Porras", null, [...slots([2, 4], "17:30", "19:30"), ...slots([6], "16:00", "18:00")]),
];

const names = (weekday: Weekday) =>
  blocksOn(ACADEMY, weekday).map((block) => [timeRange(block), block.groups.map(({ name }) => name)]);

describe("blocksOn", () => {
  it("puts the levels that train at the same time together, in order", () => {
    expect(names(1)).toEqual([
      ["15:30 a 17:30", ["Nivel 1 novato", "Nivel 2", "Nivel 5", "Recreativo"]],
      ["17:30 a 19:30", ["Nivel 1 avanzado"]],
    ]);
  });

  it("keeps apart classes that overlap without having the same hours", () => {
    expect(names(2)).toEqual([
      ["16:00 a 18:00", ["Prenivel"]],
      ["17:30 a 19:30", ["Porras"]],
    ]);
  });

  it("is empty on a day without classes", () => {
    expect(names(7)).toEqual([]);
  });
});

describe("groupsByCoach", () => {
  it("gives each coach her groups, keeping their order", () => {
    const [block] = blocksOn(ACADEMY, 1);
    expect(groupsByCoach(block.groups).map(({ coachName, groups }) => [coachName, groups.map(({ name }) => name)])).toEqual([
      ["Ana Díaz", ["Nivel 5"]],
      ["Laura Pérez", ["Nivel 1 novato", "Nivel 2", "Recreativo"]],
    ]);
  });
});

describe("blockSummary", () => {
  it("counts groups and athletes", () => {
    expect(blockSummary([{ athletes: 1 }])).toBe("1 grupo · 1 deportista");
    expect(blockSummary([{ athletes: 12 }, { athletes: 0 }])).toBe("2 grupos · 12 deportistas");
  });
});
