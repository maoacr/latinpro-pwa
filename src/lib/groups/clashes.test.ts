import { describe, expect, it } from "vitest";

import { busySlots, clashesOn, clashingClasses, coachBusyAt } from "./clashes";
import type { Slot } from "./week";

const slot = (weekday: Slot["weekday"], startsAt: string, endsAt: string): Slot => ({ weekday, startsAt, endsAt });
const group = (id: string, coachId: string, ...slots: Slot[]) => ({
  id,
  name: `Grupo ${id}`,
  coachId,
  coachName: `Coach ${coachId}`,
  slots,
});

describe("clashesOn", () => {
  it("finds a coach with two classes at once and says when both are running", () => {
    const groups = [group("a", "1", slot(1, "16:00", "17:30")), group("b", "1", slot(1, "17:00", "18:00"))];
    expect(clashesOn(groups, 1)).toMatchObject([{ coachName: "Coach 1", weekday: 1, time: "17:00" }]);
    expect(clashesOn(groups, 2)).toEqual([]);
  });

  it("ignores different coaches at the same time and back-to-back classes", () => {
    const groups = [
      group("a", "1", slot(1, "16:00", "17:00")),
      group("b", "2", slot(1, "16:00", "17:00")),
      group("c", "1", slot(1, "17:00", "18:00")),
    ];
    expect(clashesOn(groups, 1)).toEqual([]);
  });

  it("reports each pair when three classes overlap", () => {
    const same = slot(1, "16:00", "17:00");
    expect(clashesOn([group("a", "1", same), group("b", "1", same), group("c", "1", same)], 1)).toHaveLength(3);
  });
});

describe("clashingClasses", () => {
  it("marks only the classes that clash", () => {
    const groups = [
      group("a", "1", slot(1, "16:00", "17:30"), slot(3, "16:00", "17:30")),
      group("b", "1", slot(1, "17:00", "18:00")),
    ];
    expect([...clashingClasses(groups)].sort()).toEqual(["a-1-16:00", "b-1-17:00"]);
  });
});

describe("coachBusyAt", () => {
  const groups = [group("a", "1", slot(1, "16:00", "17:30")), group("b", "2", slot(1, "16:00", "17:30"))];

  it("compares with the other groups of the same coach", () => {
    expect(coachBusyAt("1", [slot(1, "17:00", "18:00")], busySlots(groups))).toEqual([{ weekday: 1, time: "17:00" }]);
    expect(coachBusyAt("3", [slot(1, "17:00", "18:00")], busySlots(groups))).toEqual([]);
  });

  it("does not compare a group with itself while editing it", () => {
    expect(coachBusyAt("1", [slot(1, "16:00", "17:30")], busySlots(groups, "a"))).toEqual([]);
  });

  it("says each day and time once", () => {
    const doubled = busySlots([...groups, group("c", "1", slot(1, "16:00", "17:00"))]);
    expect(coachBusyAt("1", [slot(1, "16:00", "17:00")], doubled)).toHaveLength(1);
  });
});
