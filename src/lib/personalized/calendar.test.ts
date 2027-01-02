import { describe, expect, it } from "vitest";

import {
  type BookingCalendar,
  canPick,
  coachWarning,
  dayForKey,
  findHour,
  firstDay,
  freeHours,
  groupsAt,
  hasOpenHours,
  monthWeeks,
  monthsOf,
  sameDayIn,
} from "./calendar";

const group = { discipline: "Gimnasia artística", hasLevels: true, recreational: false };
const calendar: BookingCalendar = {
  classMinutes: 60,
  noticeHours: 24,
  maxPerHour: 3,
  months: [],
  bookable: 2,
  days: [
    { date: "2027-01-08", hours: [{ startsAt: "09:00", state: "full", booked: 3 }, { startsAt: "10:00", state: "hers" }] },
    { date: "2027-01-09", hours: [{ startsAt: "09:00", state: "free" }, { startsAt: "10:00", state: "full", booked: 4 }] },
    { date: "2027-02-01", hours: [{ startsAt: "09:00", state: "free" }] },
  ],
  groups: [
    { ...group, id: "c", name: "Porras", discipline: "Porras", hasLevels: false, levels: [], recreational: true },
    { ...group, id: "a", name: "Competencia", levels: [3, 4] },
    { ...group, id: "b", name: "Nivel 1", levels: [1] },
  ],
  groupClasses: [
    { groupId: "a", date: "2027-01-09", startsAt: "08:30", endsAt: "09:30" },
    { groupId: "b", date: "2027-01-09", startsAt: "09:30", endsAt: "11:30" },
    { groupId: "c", date: "2027-01-09", startsAt: "10:00", endsAt: "12:00" },
  ],
};

describe("what can be booked", () => {
  it("is what is free, and for an admin also what is full", () => {
    const states = ["free", "full", "hers", "current"] as const;
    expect(states.map((state) => canPick({ startsAt: "09:00", state }, false))).toEqual([true, false, false, false]);
    expect(states.map((state) => canPick({ startsAt: "09:00", state }, true))).toEqual([true, true, false, false]);
    expect(findHour(calendar, { date: "2027-01-08", startsAt: "09:00" }, false)).toBeNull();
    expect(findHour(calendar, { date: "2027-01-08", startsAt: "09:00" }, true)).toMatchObject({ state: "full" });
    expect(findHour(calendar, { date: "2027-01-10", startsAt: "09:00" }, true)).toBeNull();
  });

  it("opens on the first day with an hour, or on the one of the class that moves", () => {
    expect(firstDay(calendar, false)).toBe("2027-01-09");
    expect(firstDay(calendar, true)).toBe("2027-01-08");
    const moving = { ...calendar, days: [...calendar.days, { date: "2027-02-03", hours: [{ startsAt: "09:00", state: "current" as const }] }] };
    expect(firstDay(moving, false)).toBe("2027-02-03");
    expect(firstDay({ ...calendar, days: [] }, false)).toBeNull();
  });

  it("counts only the free hours, and knows when there are none", () => {
    expect(calendar.days.map(freeHours)).toEqual([0, 1, 1]);
    expect(hasOpenHours({ ...calendar, days: [calendar.days[0]] }, false)).toBe(false);
    expect(hasOpenHours({ ...calendar, days: [calendar.days[0]] }, true)).toBe(true);
  });
});

describe("the month", () => {
  it("has whole weeks from Monday", () => {
    expect(monthsOf(calendar)).toEqual(["2027-01", "2027-02"]);
    const january = monthWeeks("2027-01");
    expect(january).toHaveLength(5);
    expect(january[0]).toEqual([null, null, null, null, "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(january.at(-1)).toEqual(["2027-01-25", "2027-01-26", "2027-01-27", "2027-01-28", "2027-01-29", "2027-01-30", "2027-01-31"]);
    // A February that fills four weeks.
    expect(monthWeeks("2027-02").flat()).toHaveLength(28);
  });

  it.each([
    ["ArrowRight", "2027-01-09", "2027-01-10"],
    ["ArrowLeft", "2027-01-01", "2027-01-01"],
    ["ArrowDown", "2027-01-27", "2027-02-03"],
    ["ArrowDown", "2027-02-25", "2027-02-28"],
    ["ArrowUp", "2027-02-03", "2027-01-27"],
    ["Home", "2027-01-09", "2027-01-04"],
    ["End", "2027-01-04", "2027-01-10"],
    ["PageDown", "2027-01-31", "2027-02-28"],
    ["PageDown", "2027-02-10", "2027-02-10"],
    ["PageUp", "2027-02-10", "2027-01-10"],
    ["Enter", "2027-02-10", null],
  ])("%s from %s goes to %s", (key, from, to) => expect(dayForKey(key, from, ["2027-01", "2027-02"])).toBe(to));

  it("keeps the day of the other month when it has it", () => {
    expect(sameDayIn("2027-02", "2027-01-15")).toBe("2027-02-15");
    expect(sameDayIn("2027-02", "2027-01-31")).toBe("2027-02-28");
  });
});

describe("the groups of an hour", () => {
  const at = (startsAt: string, endsAt: string) => groupsAt(calendar, { date: "2027-01-09", startsAt, endsAt });
  it("are the ones that train during any part of it, with their levels", () => {
    expect(at("09:00", "10:00")).toEqual(["Nivel 1", "Competencia (Niveles 3 y 4)"]);
    expect(at("11:00", "12:00")).toEqual(["Nivel 1", "Porras"]);
    expect(at("12:00", "13:00")).toEqual([]);
  });
});

describe("what a coach has at the hour of a class", () => {
  const free = { works: true, busy: false, groupClasses: [] };
  it("warns the admin, and only another personalized class is in the way", () => {
    expect(coachWarning(free)).toBeNull();
    expect(coachWarning({ ...free, busy: true, works: false })).toBe("Ya tiene otra personalizada a esa hora");
    expect(coachWarning({ ...free, works: false, groupClasses: [{ name: "Nivel 2", startsAt: "15:30", endsAt: "17:30" }] })).toBe(
      "No trabaja a esa hora. Tiene clase de grupo: Nivel 2, 15:30 a 17:30",
    );
  });
});
