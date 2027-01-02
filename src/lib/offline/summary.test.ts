import { describe, expect, it } from "vitest";

import type { Group } from "@/lib/groups/groups";
import type { PersonalizedClass } from "@/lib/personalized/classes";

import { comingDays, keptClasses, lastKeptDay } from "./summary";

const TODAY = "2027-01-06"; // Wednesday
const SECRET = "Fractura de muñeca";

const group: Group = {
  id: "g1",
  name: "Nivel 1 novato",
  disciplineId: "d1",
  discipline: "Gimnasia artística",
  hasLevels: true,
  levels: [1],
  recreational: false,
  coachId: "c1",
  coachName: "Laura Pérez",
  slots: [
    { weekday: 1, startsAt: "15:30", endsAt: "17:30" },
    { weekday: 3, startsAt: "15:30", endsAt: "17:30" },
  ],
};

const booked: PersonalizedClass = {
  id: "p1",
  athleteId: "a1",
  athleteName: "Sofía Ramírez",
  coachId: "c1",
  coachName: "Laura Pérez",
  date: "2027-01-09",
  startsAt: "10:00",
  endsAt: "11:00",
  status: "scheduled",
  attendance: null,
  movedFrom: null,
  cancelReason: null,
  cancelledByAthlete: false,
  canChange: true,
  noticeHours: 24,
};

const source = {
  groups: [group],
  changes: [
    {
      id: "x1",
      groupId: "g1",
      groupName: group.name,
      date: "2027-01-11",
      startsAt: "15:30",
      endsAt: "17:30",
      reason: SECRET,
      makeup: true,
      makeupDate: "2027-01-12",
      makeupStartsAt: "15:30",
      makeupEndsAt: "17:30",
    },
  ] as never,
  exceptions: [
    { id: "e1", kind: "closed", fromDate: "2027-01-13", toDate: "2027-01-13", startsAt: null, endsAt: null, reason: SECRET },
  ] as never,
  personalized: [booked, { ...booked, id: "p2", status: "cancelled" as const, date: "2027-01-08", cancelReason: SECRET }],
};

describe("keptClasses", () => {
  it("has the classes from today to the end of next week, with the ones that changed", () => {
    expect(lastKeptDay(TODAY)).toBe("2027-01-17");
    expect(keptClasses(source, "athlete", TODAY).map(({ date, title, state }) => [date, title, state])).toEqual([
      ["2027-01-06", "Nivel 1 novato", "usual"],
      ["2027-01-09", "Clase personalizada", "usual"],
      ["2027-01-11", "Nivel 1 novato", "cancelled"],
      ["2027-01-12", "Nivel 1 novato", "makeup"],
      ["2027-01-13", "Nivel 1 novato", "cancelled"],
    ]);
  });

  it.each([
    ["athlete", "Gimnasia artística", "Con Laura Pérez"],
    ["coach", "Gimnasia artística", "Clase personalizada"],
    ["admin", "Gimnasia artística · Laura Pérez", "Clase personalizada · con Laura Pérez"],
  ] as const)("says to the %s only what she does not know", (role, ofGroup, ofPersonalized) => {
    const classes = keptClasses(source, role, TODAY);
    expect(classes[0].detail).toBe(ofGroup);
    expect(classes[1]).toMatchObject({
      title: role === "athlete" ? "Clase personalizada" : "Sofía Ramírez",
      detail: ofPersonalized,
    });
  });

  it("keeps a class that waits for its coach (L109)", () => {
    const waiting = { ...source, groups: [], personalized: source.personalized.map((item) => ({ ...item, coachId: null, coachName: null })) };
    expect(keptClasses(waiting, "athlete", TODAY)[0].detail).toBe("Entrenador por asignar");
    expect(keptClasses(waiting, "admin", TODAY)[0].detail).toBe("Clase personalizada · entrenador por asignar");
  });

  it("carries nothing else: no reasons, ids or levels", () => {
    for (const role of ["athlete", "coach", "admin"] as const) {
      const classes = keptClasses(source, role, TODAY);
      expect(JSON.stringify(classes)).not.toContain(SECRET);
      for (const item of classes) {
        expect(Object.keys(item).sort()).toEqual(["date", "detail", "endsAt", "startsAt", "state", "title"]);
      }
    }
  });

  it("does not repeat a group that is its discipline", () => {
    const porras = { ...group, name: "Porras", discipline: "Porras" };
    expect(keptClasses({ ...source, groups: [porras] }, "coach", TODAY)[0].detail).toBeNull();
  });
});

describe("comingDays", () => {
  const classes = keptClasses(source, "athlete", TODAY);

  it("leaves out what ended by the clock of the device", () => {
    expect(comingDays(classes, "2027-01-06 17:29")[0].date).toBe("2027-01-06");
    expect(comingDays(classes, "2027-01-06 17:30")[0].date).toBe("2027-01-09");
    expect(comingDays(classes, "2027-01-18 08:00")).toEqual([]);
  });
});
