import { describe, expect, it } from "vitest";

import type { Slot, Weekday } from "@/lib/groups/week";
import type { GroupClassChange, HoursException } from "@/lib/hours/hours";
import type { PersonalizedClass } from "@/lib/personalized/classes";

import { type AgendaDay, type AgendaSource, entriesByCoach, findGroupClass, groupEntries, weekAgenda } from "./agenda";
import { parseClassKey, parseMyClasses } from "./my-classes";
import { defaultDay, lastMonday, parseWeek, weekHref, weekLabel } from "./week";

// Wednesday, December 30, 2026.
const TODAY = "2026-12-30";
const MONDAY = "2026-12-28";

const slots = (days: Weekday[], startsAt: string, endsAt: string): Slot[] =>
  days.map((weekday) => ({ weekday, startsAt, endsAt }));

const group = (name: string, level: number | null, times: Slot[], coachName = "Laura Pérez") => ({
  id: name, name, levels: level === null ? [] : [level], recreational: level === null, coachId: coachName, coachName, slots: times,
});
type TestGroup = ReturnType<typeof group>;

const early = slots([1, 3, 5], "15:30", "17:30");

// The timetable the owner dictated (L65).
const ACADEMY = [
  group("Recreativo", null, early),
  group("Nivel 5", 5, early, "Ana Díaz"),
  group("Nivel 2", 2, early),
  group("Nivel 1 avanzado", 1, slots([1, 3, 5], "17:30", "19:30")),
  group("Nivel 1 novato", 1, early),
  group("Prenivel", 0, [...slots([2, 4], "16:00", "18:00"), ...slots([6], "10:00", "12:00")]),
  group("Porras", null, [...slots([2, 4], "17:30", "19:30"), ...slots([6], "16:00", "18:00")]),
];

const change = (values: Partial<GroupClassChange>): GroupClassChange => ({
  id: "x", groupId: "Nivel 2", groupName: "Nivel 2", date: "2027-01-01", startsAt: "15:30", endsAt: "17:30",
  reason: "Año Nuevo", makeup: false, makeupDate: null, makeupStartsAt: null, makeupEndsAt: null, ...values,
});
const closure = (values: Partial<HoursException> = {}): HoursException => ({
  id: "e", kind: "closed", fromDate: "2027-01-01", toDate: "2027-01-01", startsAt: null, endsAt: null, reason: "Año Nuevo", ...values,
});
const booked = (values: Partial<PersonalizedClass> = {}) =>
  ({ id: "p", athleteName: "Sofía", coachName: "Ana Díaz", date: "2027-01-02", startsAt: "10:00", endsAt: "11:00", status: "scheduled", ...values }) as PersonalizedClass;

const week = (source: Partial<AgendaSource<TestGroup>>, monday = MONDAY) =>
  weekAgenda({ groups: ACADEMY, changes: [], exceptions: [], personalized: [], ...source }, { monday, today: TODAY });

const cards = (day: AgendaDay<TestGroup>) =>
  day.blocks.map((block) => [
    `${block.startsAt} a ${block.endsAt}`,
    block.kind === "group" ? block.entries.map(({ group: { name } }) => name) : block.classes.map(({ athleteName }) => athleteName),
  ]);
const states = (day: AgendaDay<TestGroup>) => groupEntries([day]).map(({ group: { name }, state }) => `${name}: ${state}`);

describe("weekAgenda", () => {
  it("has the seven dates, and puts the levels that train at the same time together, in order (L65)", () => {
    const days = week({});
    expect(days.map(({ date }) => date.slice(5))).toEqual(["12-28", "12-29", "12-30", "12-31", "01-01", "01-02", "01-03"]);
    expect(cards(days[0])).toEqual([
      ["15:30 a 17:30", ["Nivel 1 novato", "Nivel 2", "Nivel 5", "Recreativo"]],
      ["17:30 a 19:30", ["Nivel 1 avanzado"]],
    ]);
    expect(cards(days[6])).toEqual([]);
  });

  it("keeps apart classes that overlap without having the same hours", () => {
    expect(cards(week({})[1])).toEqual([
      ["16:00 a 18:00", ["Prenivel"]],
      ["17:30 a 19:30", ["Porras"]],
    ]);
  });

  it("puts the personalized classes in their hour, without the cancelled ones", () => {
    const personalized = [booked({ athleteName: "Zoe" }), booked({ id: "q" }), booked({ id: "r", status: "cancelled" })];
    expect(cards(week({ personalized })[5])).toEqual([
      ["10:00 a 11:00", ["Sofía", "Zoe"]],
      ["10:00 a 12:00", ["Prenivel"]],
      ["16:00 a 18:00", ["Porras"]],
    ]);
  });

  it("marks only the cancelled class, once, and adds its make-up on its date", () => {
    const makeup = { makeup: true, makeupDate: "2027-01-02", makeupStartsAt: "08:00", makeupEndsAt: "10:00" };
    const days = week({ changes: [change(makeup)] });
    expect(states(days[4])).toContain("Nivel 2: cancelled");
    expect(states(days[4]).filter((state) => state.startsWith("Nivel 2"))).toHaveLength(1);
    expect(states(days[4])).toContain("Nivel 5: usual");
    expect(states(days[5])).toContain("Nivel 2: makeup");
    expect(cards(days[5])[0]).toEqual(["08:00 a 10:00", ["Nivel 2"]]);
  });

  it("shows a make-up in its own week, also when the cancelled class was in another one", () => {
    const makeup = { makeup: true, makeupDate: "2027-01-09", makeupStartsAt: "08:00", makeupEndsAt: "10:00" };
    expect(states(week({ changes: [change(makeup)] }, "2027-01-04")[5])).toContain("Nivel 2: makeup");
  });

  it("still shows a cancelled class whose hours the group no longer has", () => {
    const days = week({ groups: [group("Nivel 2", 2, slots([5], "17:30", "19:30"))], changes: [change({})] });
    expect(states(days[4])).toEqual(["Nivel 2: cancelled", "Nivel 2: usual"]);
  });

  it("does not give a class inside a closure, even of a group created later", () => {
    const [wholeDay] = week({ exceptions: [closure()] }).slice(4);
    expect(new Set(groupEntries([wholeDay]).map(({ state }) => state))).toEqual(new Set(["cancelled"]));
    expect(wholeDay.exceptions).toHaveLength(1);
    const evening = week({ exceptions: [closure({ startsAt: "17:30", endsAt: "20:00" })] })[4];
    expect(states(evening)).toContain("Nivel 1 avanzado: cancelled");
    expect(states(evening)).toContain("Nivel 2: usual");
  });

  it("leaves the classes of today that started before the academy closed the rest of the day", () => {
    const days = week({ exceptions: [closure({ fromDate: TODAY, toDate: TODAY })] });
    expect(states(days[2])).toContain("Nivel 2: usual");
  });

  it("does not cancel anything on a day with extra hours", () => {
    expect(states(week({ exceptions: [closure({ kind: "open", startsAt: "14:00", endsAt: "20:00" })] })[4])).toContain("Nivel 2: usual");
  });

  it("separates a card by coach", () => {
    const [block] = week({})[0].blocks;
    if (block.kind !== "group") throw new Error("a card of groups");
    expect(entriesByCoach(block.entries).map(({ coachName, entries }) => [coachName, entries.length])).toEqual([
      ["Ana Díaz", 1],
      ["Laura Pérez", 3],
    ]);
  });
});

describe("findGroupClass", () => {
  const source = { groups: ACADEMY, changes: [], exceptions: [], personalized: [] };
  it("finds the class of a group at its date and hour, and nothing else", () => {
    expect(findGroupClass(source, { groupId: "Nivel 2", date: "2027-01-04", startsAt: "15:30" }, TODAY)?.state).toBe("usual");
    expect(findGroupClass(source, { groupId: "Nivel 2", date: "2027-01-05", startsAt: "15:30" }, TODAY)).toBeNull();
    expect(findGroupClass(source, { groupId: "Otro", date: "2027-01-04", startsAt: "15:30" }, TODAY)).toBeNull();
  });
});

describe("the week in the address", () => {
  it("takes any day of a week it can show, and otherwise opens on this one", () => {
    expect(parseWeek("2027-01-06", TODAY)).toBe("2027-01-04");
    expect(lastMonday(TODAY)).toBe("2027-03-01");
    expect(parseWeek("2027-03-01", TODAY)).toBe("2027-03-01");
    for (const value of [undefined, "", "x", "2027-02-31", "2026-12-21", "2027-03-08"]) expect(parseWeek(value, TODAY)).toBe(MONDAY);
  });

  it("opens on today, and on Monday in the other weeks", () => {
    expect(defaultDay(MONDAY, TODAY)).toBe(3);
    expect(defaultDay("2027-01-04", TODAY)).toBe(1);
  });

  it("writes only what is not usual", () => {
    expect(weekHref("/x", { monday: MONDAY, today: TODAY })).toBe("/x");
    expect(weekHref("/x", { monday: "2027-01-04", today: TODAY, params: { ver: undefined, vista: "semana" } }, 2)).toBe(
      "/x?vista=semana&semana=2027-01-04&dia=2",
    );
  });

  it("names the week by its dates", () => {
    expect(weekLabel(MONDAY)).toBe("28 de diciembre al 3 de enero");
    expect(weekLabel("2027-01-04")).toBe("4 al 10 de enero");
  });
});

describe("parseMyClasses", () => {
  it("opens on the list of this week, with everything", () => {
    expect(parseMyClasses({}, TODAY)).toEqual({ isWeek: false, filter: "todas", monday: MONDAY, day: 3, today: TODAY });
    // The list is always this week.
    expect(parseMyClasses({ semana: "2027-01-04", ver: "otra" }, TODAY)).toMatchObject({ monday: MONDAY, filter: "todas" });
    expect(parseMyClasses({ vista: "semana", semana: "2027-01-04", ver: "grupales" }, TODAY)).toMatchObject({
      isWeek: true, monday: "2027-01-04", day: 1, filter: "grupales",
    });
  });
});

describe("parseClassKey", () => {
  const id = "0b6f7c1e-3a55-4a43-9d0a-1f2e3d4c5b6a";
  it("reads the key of the attendance, and refuses anything else", () => {
    expect(parseClassKey(`${id}_2027-01-04_1530`)).toEqual({ groupId: id, date: "2027-01-04", startsAt: "15:30" });
    for (const key of ["x", `g1_2027-01-04_1530`, `${id}_2027-02-31_1530`, `${id}_2027-01-04`]) expect(parseClassKey(key)).toBeNull();
  });
});
