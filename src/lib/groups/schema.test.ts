import { describe, expect, it } from "vitest";

import {
  GROUP_MESSAGES,
  type GroupFormValues,
  groupFieldErrors,
  levelInUseMessage,
  parseDay,
  parseGroupForm,
} from "./schema";

const ID = "8f1d3c2a-6b4e-4c1d-9a7b-2e5f6a7b8c9d";

const values = (override: Partial<GroupFormValues> = {}): GroupFormValues => ({
  name: " Nivel 2 tarde ",
  disciplineId: ID,
  levels: ["3", "recreational", "0"],
  coachId: ID,
  slots: [
    { weekday: 3, startsAt: "16:00", endsAt: "17:30" },
    { weekday: 1, startsAt: "16:00", endsAt: "17:30" },
  ],
  ...override,
});

function errorsOf(override: Partial<GroupFormValues>) {
  const parsed = parseGroupForm(values(override));
  return parsed.success ? {} : groupFieldErrors(parsed.error);
}

describe("parseGroupForm", () => {
  it("trims the name, separates Recreativo from the levels and sorts both the levels and the week", () => {
    expect(parseGroupForm(values()).data).toEqual({
      name: "Nivel 2 tarde",
      disciplineId: ID,
      levels: [0, 3],
      recreational: true,
      coachId: ID,
      slots: [
        { weekday: 1, startsAt: "16:00", endsAt: "17:30" },
        { weekday: 3, startsAt: "16:00", endsAt: "17:30" },
      ],
    });
  });

  it("takes a group with only one level, or only with Recreativo", () => {
    expect(parseGroupForm(values({ levels: ["0"] })).data).toMatchObject({ levels: [0], recreational: false });
    expect(parseGroupForm(values({ levels: ["recreational"] })).data).toMatchObject({ levels: [], recreational: true });
  });

  it("drops the seconds some browsers add to a time", () => {
    const slots = [{ weekday: 1, startsAt: "16:00:00", endsAt: "17:30:00" }];
    expect(parseGroupForm(values({ slots })).data?.slots[0]).toMatchObject({ startsAt: "16:00", endsAt: "17:30" });
  });

  it("asks for every required field at once", () => {
    expect(
      errorsOf({ name: "  ", disciplineId: "", levels: [], coachId: "", slots: [] }),
    ).toEqual({
      name: GROUP_MESSAGES.nameRequired,
      disciplineId: GROUP_MESSAGES.disciplineRequired,
      levels: GROUP_MESSAGES.levelsRequired,
      coachId: GROUP_MESSAGES.coachRequired,
      slots: GROUP_MESSAGES.slotsRequired,
    });
  });

  it("refuses a level that does not exist", () => {
    expect(errorsOf({ levels: ["2", "6"] })).toEqual({ levels: GROUP_MESSAGES.levelsRequired });
  });

  it("limits the name to 60 characters", () => {
    expect(errorsOf({ name: "a".repeat(60) })).toEqual({});
    expect(errorsOf({ name: "a".repeat(61) })).toEqual({ name: GROUP_MESSAGES.nameTooLong });
  });

  it("points at the time of the slot that is wrong", () => {
    expect(
      errorsOf({
        slots: [
          { weekday: 1, startsAt: "", endsAt: "" },
          { weekday: 2, startsAt: "18:00", endsAt: "17:00" },
          { weekday: 3, startsAt: "18:00", endsAt: "18:00" },
        ],
      }),
    ).toEqual({
      "slots.0.startsAt": GROUP_MESSAGES.startRequired,
      "slots.0.endsAt": GROUP_MESSAGES.endRequired,
      "slots.1.endsAt": GROUP_MESSAGES.endAfterStart,
      "slots.2.endsAt": GROUP_MESSAGES.endAfterStart,
    });
  });

  it("refuses two slots of the group that overlap, and a weekday that does not exist", () => {
    expect(
      errorsOf({
        slots: [
          { weekday: 1, startsAt: "16:00", endsAt: "17:30" },
          { weekday: 1, startsAt: "17:00", endsAt: "18:00" },
        ],
      }),
    ).toEqual({ "slots.1.startsAt": GROUP_MESSAGES.slotsOverlap });
    expect(errorsOf({ slots: [{ weekday: 9, startsAt: "16:00", endsAt: "17:00" }] })).toEqual({
      slots: GROUP_MESSAGES.slotsRequired,
    });
  });
});

describe("levelInUseMessage", () => {
  it.each([
    [
      [{ modality: "competitive", level: 3, athletes: 1 }],
      "En este grupo hay 1 deportista de Nivel 3. Pásala a otro grupo antes de quitar ese nivel.",
    ],
    [
      [
        { modality: "competitive", level: 0, athletes: 4 },
        { modality: "competitive", level: 3, athletes: 2 },
        { modality: "recreational", level: null, athletes: 1 },
      ],
      "En este grupo hay 4 deportistas de Prenivel, 2 de Nivel 3 y 1 de Recreativo. Pásalas a otro grupo antes de quitar esos niveles.",
    ],
  ] as const)("says who has to move first: %j", (levels, message) => {
    expect(levelInUseMessage(levels)).toBe(message);
  });
});

describe("parseDay", () => {
  it.each([
    ["3", 3],
    [["5", "1"], 5],
    [undefined, 2],
    ["8", 2],
    ["lunes", 2],
  ] as const)("%j → %s", (value, expected) => {
    expect(parseDay(value as string | string[] | undefined, 2)).toBe(expected);
  });
});
