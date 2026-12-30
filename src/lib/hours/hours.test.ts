import { describe, expect, it } from "vitest";

import {
  type ExceptionValues,
  type GroupClassChange,
  HOURS_MESSAGES,
  type HoursException,
  cancelGroupClassSchema,
  closesDay,
  comingChanges,
  comingClasses,
  datesLabel,
  exceptionErrors,
  exceptionHours,
  exceptionSchema,
  makeupLabel,
  makeupSchema,
  parseWeek,
  weekErrors,
} from "./hours";

// Wednesday, December 30, 2026.
const TODAY = "2026-12-30";

const change = (over: Partial<GroupClassChange> = {}): GroupClassChange => ({
  id: "x",
  groupId: "g",
  groupName: "Nivel 2",
  date: "2027-01-01",
  startsAt: "16:00",
  endsAt: "18:00",
  reason: "Año Nuevo",
  makeup: false,
  makeupDate: null,
  makeupStartsAt: null,
  makeupEndsAt: null,
  ...over,
});
const madeUp = { makeup: true, makeupDate: "2027-01-09", makeupStartsAt: "10:00", makeupEndsAt: "12:00" };

describe("the usual week", () => {
  const range = (weekday: number, startsAt: string, endsAt: string) => ({ weekday, startsAt, endsAt });

  it("takes several ranges per day and puts them in order", () => {
    const parsed = parseWeek([range(2, "08:00", "12:00"), range(1, "14:00", "20:00"), range(1, "08:00", "12:00")]);
    expect(parsed.data).toEqual([range(1, "08:00", "12:00"), range(1, "14:00", "20:00"), range(2, "08:00", "12:00")]);
  });

  it("marks the range that is wrong, or that crosses another of its day", () => {
    const parsed = parseWeek([range(1, "08:00", "12:00"), range(1, "11:00", "13:00"), range(3, "14:00", "14:00"), range(4, "", "10:00")]);
    expect(weekErrors(parsed.error!)).toMatchObject({
      "2.endsAt": HOURS_MESSAGES.endAfterStart,
      "3.startsAt": HOURS_MESSAGES.startRequired,
    });
    const crossed = parseWeek([range(1, "08:00", "12:00"), range(1, "11:00", "13:00")]);
    expect(weekErrors(crossed.error!)).toEqual({ "1.startsAt": HOURS_MESSAGES.overlap });
  });

  it("lets one range start when the other ends", () => {
    expect(parseWeek([range(1, "08:00", "12:00"), range(1, "12:00", "13:00")]).success).toBe(true);
  });
});

describe("dates that are not usual", () => {
  const values: ExceptionValues = {
    kind: "closed",
    fromDate: "2027-01-11",
    toDate: "",
    allDay: true,
    startsAt: "",
    endsAt: "",
    reason: "Reyes Magos",
  };
  const parse = (over: Partial<ExceptionValues>, owner: string | null = null) =>
    exceptionSchema(owner, TODAY).safeParse({ ...values, ...over });
  const errors = (over: Partial<ExceptionValues>, owner: string | null = null) =>
    exceptionErrors(parse(over, owner).error!);

  it("closes one whole day, or some hours of several days", () => {
    expect(parse({}).data).toEqual({
      kind: "closed",
      fromDate: "2027-01-11",
      toDate: "2027-01-11",
      startsAt: null,
      endsAt: null,
      reason: "Reyes Magos",
    });
    expect(parse({ toDate: "2027-01-13", allDay: false, startsAt: "14:00", endsAt: "16:00" }).data).toMatchObject({
      toDate: "2027-01-13",
      startsAt: "14:00",
      endsAt: "16:00",
    });
  });

  it("asks for the hours of an extra opening even with 'all day' ticked", () => {
    expect(errors({ kind: "open" })).toEqual({
      startsAt: HOURS_MESSAGES.startRequired,
      endsAt: HOURS_MESSAGES.endRequired,
    });
  });

  it("asks why the academy closes, because the athletes read it, and not why a coach does not come", () => {
    expect(errors({ reason: " " })).toEqual({ reason: HOURS_MESSAGES.reasonRequired });
    expect(parse({ reason: "" }, "coach").data?.reason).toBeNull();
  });

  it.each([
    [{ fromDate: "" }, { fromDate: HOURS_MESSAGES.dateRequired }],
    [{ fromDate: "2026-12-29" }, { fromDate: HOURS_MESSAGES.datePast }],
    [{ toDate: "2027-01-10" }, { toDate: HOURS_MESSAGES.dateOrder }],
    [{ toDate: "2027-06-01" }, { toDate: HOURS_MESSAGES.dateSpan }],
    [{ allDay: false, startsAt: "16:00", endsAt: "14:00" }, { endsAt: HOURS_MESSAGES.endAfterStart }],
  ])("refuses %o", (over, expected) => expect(errors(over)).toEqual(expected));

  it("says the dates and the hours", () => {
    const day: HoursException = { id: "1", kind: "closed", fromDate: "2027-01-11", toDate: "2027-01-11", startsAt: null, endsAt: null, reason: null };
    expect(datesLabel(day)).toBe("Lunes 11 de enero");
    expect(datesLabel({ ...day, toDate: "2027-01-13" })).toBe("Del 11 de enero al 13 de enero");
    expect(exceptionHours(day)).toBe("Todo el día");
    expect(exceptionHours({ startsAt: "08:00", endsAt: "12:00" })).toBe("08:00 a 12:00");
    expect(closesDay([day], "2027-01-11")).toBe(true);
    expect(closesDay([{ ...day, startsAt: "08:00", endsAt: "12:00" }], "2027-01-11")).toBe(false);
  });
});

describe("classes of a group that do not happen (L75)", () => {
  it("says whether each one is made up, and when", () => {
    expect(makeupLabel(change())).toBe("No se repone");
    expect(makeupLabel(change({ makeup: true }))).toBe("Por reponer");
    expect(makeupLabel(change(madeUp))).toBe("Se repone el sábado 9 de enero · 10:00 a 12:00");
  });

  it("tells the athletes about what is still to come, and about what is still owed to them", () => {
    const past = { date: "2026-12-28" };
    expect(comingChanges([change()], TODAY)).toHaveLength(1);
    expect(comingChanges([change(past)], TODAY)).toHaveLength(0);
    expect(comingChanges([change({ ...past, makeup: true })], TODAY)).toHaveLength(1);
    expect(comingChanges([change({ ...past, ...madeUp })], TODAY)).toHaveLength(1);
    expect(comingChanges([change({ ...past, ...madeUp, makeupDate: "2026-12-29" })], TODAY)).toHaveLength(0);
  });

  it("offers to cancel the coming classes: without the cancelled ones and with the make-ups", () => {
    const friday = { weekday: 5 as const, startsAt: "16:00", endsAt: "18:00" };
    const classes = comingClasses([friday], [change(madeUp)], TODAY);
    expect(classes.slice(0, 3)).toEqual([
      { date: "2027-01-08", startsAt: "16:00", endsAt: "18:00" },
      { date: "2027-01-09", startsAt: "10:00", endsAt: "12:00" },
      { date: "2027-01-15", startsAt: "16:00", endsAt: "18:00" },
    ]);
  });

  it("only accepts a cancellation with its reason and the decision, and a make-up with date and hour", () => {
    const values = { date: "2027-01-08", startsAt: "16:00", reason: "Evento", makeup: true };
    expect(cancelGroupClassSchema.safeParse(values).success).toBe(true);
    expect(cancelGroupClassSchema.safeParse({ ...values, makeup: null }).success).toBe(false);
    expect(cancelGroupClassSchema.safeParse({ ...values, reason: " " }).success).toBe(false);
    expect(makeupSchema.safeParse({ makeup: true, date: "2027-01-09", startsAt: null }).success).toBe(false);
    expect(makeupSchema.safeParse({ makeup: false, date: null, startsAt: null }).success).toBe(true);
  });
});
