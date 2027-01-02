import { z } from "zod";

import { UUID } from "@/lib/athletes/schema";
import { addDays, dayAndMonth, isoWeekday, longDay } from "@/lib/attendance/dates";
import { timeRange } from "@/lib/groups/blocks";
import { type Slot, compareSlots, isWeekday, slotsOverlap } from "@/lib/groups/week";
import type { PersonalizedClass } from "@/lib/personalized/classes";

/*
 * Hours of the academy and of each coach (ADR-0038): a usual week, with several ranges per
 * day, and the dates that are not usual. Shared by the forms and the server actions; the
 * database is the source of truth.
 */

/** Whose hours: null is the academy. */
export type Owner = string | null;

/**
 * When a coach takes personalized classes (L81): in all the hours of the academy, as they
 * are each day; in hours of her own; or never.
 */
export type CoachWeekSource = "academy" | "own" | "none";
export type CoachWeek = {
  source: CoachWeekSource;
  /** Her usual week: the one of the academy while she follows it. */
  hours: Slot[];
};

export type HoursExceptionKind = "closed" | "open";

export type HoursException = {
  id: string;
  kind: HoursExceptionKind;
  fromDate: string;
  toDate: string;
  /** Null: the whole day. */
  startsAt: string | null;
  endsAt: string | null;
  reason: string | null;
};

/** A group class that does not happen, and its make-up (L75). */
export type GroupClassChange = {
  id: string;
  groupId: string;
  groupName: string;
  date: string;
  startsAt: string;
  endsAt: string;
  reason: string;
  makeup: boolean;
  /** Null while it is still to be scheduled. */
  makeupDate: string | null;
  makeupStartsAt: string | null;
  makeupEndsAt: string | null;
};

/* -- Words ---------------------------------------------------------------------------- */

/** "Viernes 8 de enero", "Viernes 8 de enero al lunes 11 de enero" */
export function datesLabel({ fromDate, toDate }: Pick<HoursException, "fromDate" | "toDate">): string {
  if (fromDate === toDate) return longDay(fromDate);
  return `Del ${dayAndMonth(fromDate)} al ${dayAndMonth(toDate)}`;
}

/** "Todo el día" or "8:00 a 12:00" */
export function exceptionHours({ startsAt, endsAt }: Pick<HoursException, "startsAt" | "endsAt">): string {
  return startsAt && endsAt ? timeRange({ startsAt, endsAt }) : "Todo el día";
}

/** Whether a closure covers the whole of a date: a holiday already closed is not offered again. */
export const closesDay = (exceptions: readonly HoursException[], date: string) =>
  exceptions.some(
    ({ kind, fromDate, toDate, startsAt }) => kind === "closed" && startsAt === null && fromDate <= date && date <= toDate,
  );

/** "Se repone el sábado 9 de enero · 10:00 a 12:00", "Por reponer" or "No se repone". */
export function makeupLabel({ makeup, makeupDate, makeupStartsAt, makeupEndsAt }: GroupClassChange): string {
  if (!makeup) return "No se repone";
  if (!makeupDate || !makeupStartsAt || !makeupEndsAt) return "Por reponer";
  const day = longDay(makeupDate);
  return `Se repone el ${day.charAt(0).toLowerCase()}${day.slice(1)} · ${timeRange({ startsAt: makeupStartsAt, endsAt: makeupEndsAt })}`;
}

/** What athletes and coaches must know: classes still to come, and make-ups to come or without a date yet. */
export const comingChanges = (changes: readonly GroupClassChange[], today: string) =>
  changes.filter(({ date, makeup, makeupDate }) => date >= today || (makeup && (makeupDate ?? today) >= today));

/** How far ahead one class of a group can be cancelled from its screen. */
const CANCEL_DAYS = 56;

export type ComingClass = { date: string; startsAt: string; endsAt: string };

/** Classes of a group from today on, first to last: with its make-ups and without the cancelled ones. */
export function comingClasses(
  slots: readonly Slot[],
  changes: readonly GroupClassChange[],
  today: string,
): ComingClass[] {
  const cancelled = new Set(changes.map(({ date, startsAt }) => `${date} ${startsAt}`));
  const usual = Array.from({ length: CANCEL_DAYS }, (_, days) => addDays(today, days)).flatMap((date) =>
    slots
      .filter(({ weekday, startsAt }) => weekday === isoWeekday(date) && !cancelled.has(`${date} ${startsAt}`))
      .map(({ startsAt, endsAt }) => ({ date, startsAt, endsAt })),
  );
  const makeups = changes.flatMap(({ makeupDate, makeupStartsAt, makeupEndsAt }) =>
    makeupDate && makeupStartsAt && makeupEndsAt && makeupDate >= today
      ? [{ date: makeupDate, startsAt: makeupStartsAt, endsAt: makeupEndsAt }]
      : [],
  );
  return [...usual, ...makeups].sort(
    (a, b) => a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt),
  );
}

/* -- Usual week ----------------------------------------------------------------------- */

export type HourValues = { weekday: number; startsAt: string; endsAt: string };
export type HourErrorKey = `${number}.${"startsAt" | "endsAt"}`;
export type HourErrors = Partial<Record<HourErrorKey, string>>;
export const hourErrorKey = (index: number, time: "startsAt" | "endsAt"): HourErrorKey => `${index}.${time}`;

export const HOURS_MESSAGES = {
  startRequired: "Escribe la hora de inicio.",
  endRequired: "Escribe la hora de fin.",
  endAfterStart: "La hora de fin debe ser después de la hora de inicio.",
  overlap: "Se cruza con otras horas del mismo día.",
  empty: "Deja al menos un día con horas.",
  dateRequired: "Elige la fecha.",
  datePast: "Elige una fecha desde hoy.",
  dateOrder: "La última fecha no puede ser antes de la primera.",
  dateSpan: "Elige máximo 3 meses.",
  reasonRequired: "Selecciona un motivo.",
  reasonTooLong: "Escribe máximo 100 caracteres.",
} as const;

export const REASON_MAX = 100;
const MAX_DAYS = 92;

const time = (message: string) =>
  z
    .string({ error: message })
    .regex(/^([01]\d|2[0-3]):[0-5]\d(:\d{2})?$/, { error: message })
    .transform((value) => value.slice(0, 5));

const weekSchema = z
  .array(
    z
      .object({
        weekday: z.number().refine(isWeekday),
        startsAt: time(HOURS_MESSAGES.startRequired),
        endsAt: time(HOURS_MESSAGES.endRequired),
      })
      .refine(({ startsAt, endsAt }) => startsAt < endsAt, { error: HOURS_MESSAGES.endAfterStart, path: ["endsAt"] }),
  )
  .max(70)
  .superRefine((hours, ctx) => {
    hours.forEach((hour, index) => {
      if (hours.slice(0, index).some((other) => slotsOverlap(other as Slot, hour as Slot))) {
        ctx.addIssue({ code: "custom", path: [index, "startsAt"], message: HOURS_MESSAGES.overlap });
      }
    });
  })
  .transform((hours) => (hours as Slot[]).toSorted(compareSlots));

export const parseWeek = (values: unknown) => weekSchema.safeParse(values);

export function weekErrors(error: z.ZodError): HourErrors {
  const errors: HourErrors = {};
  for (const { path, message } of error.issues) {
    if (path.length === 2) errors[`${Number(path[0])}.${path[1] as "startsAt" | "endsAt"}`] ??= message;
  }
  return errors;
}

/* -- Dates that are not usual --------------------------------------------------------- */

export type ExceptionValues = {
  kind: HoursExceptionKind;
  fromDate: string;
  /** Empty: only that day. */
  toDate: string;
  allDay: boolean;
  startsAt: string;
  endsAt: string;
  reason: string;
};
export type ExceptionErrors = Partial<Record<keyof ExceptionValues, string>>;

const date = z.iso.date({ error: HOURS_MESSAGES.dateRequired });
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** `reasonRequired`: closing the academy needs one, because the athletes read it. */
export const exceptionSchema = (owner: Owner, today: string) =>
  z
    .object({
      kind: z.enum(["closed", "open"]),
      fromDate: date.refine((value) => value >= today, { error: HOURS_MESSAGES.datePast }),
      toDate: z.union([z.literal(""), date]),
      allDay: z.boolean(),
      startsAt: z.string(),
      endsAt: z.string(),
      reason: z.string().trim().max(REASON_MAX, { error: HOURS_MESSAGES.reasonTooLong }),
    })
    .superRefine((value, ctx) => {
      const issue = (path: keyof ExceptionValues, message: string) => ctx.addIssue({ code: "custom", path: [path], message });
      if (value.toDate !== "" && value.toDate < value.fromDate) issue("toDate", HOURS_MESSAGES.dateOrder);
      else if (value.toDate !== "" && daysBetween(value.fromDate, value.toDate) > MAX_DAYS) issue("toDate", HOURS_MESSAGES.dateSpan);
      if (owner === null && value.kind === "closed" && value.reason === "") issue("reason", HOURS_MESSAGES.reasonRequired);
      if (value.kind === "closed" && value.allDay) return;
      const start = time(HOURS_MESSAGES.startRequired).safeParse(value.startsAt);
      const end = time(HOURS_MESSAGES.endRequired).safeParse(value.endsAt);
      if (!start.success) issue("startsAt", HOURS_MESSAGES.startRequired);
      if (!end.success) issue("endsAt", HOURS_MESSAGES.endRequired);
      if (start.success && end.success && start.data >= end.data) issue("endsAt", HOURS_MESSAGES.endAfterStart);
    })
    .transform(({ allDay, ...value }): Omit<HoursException, "id"> => {
      const wholeDay = value.kind === "closed" && allDay;
      return {
        kind: value.kind,
        fromDate: value.fromDate,
        toDate: value.toDate || value.fromDate,
        startsAt: wholeDay ? null : value.startsAt.slice(0, 5),
        endsAt: wholeDay ? null : value.endsAt.slice(0, 5),
        reason: value.reason || null,
      };
    });

export function exceptionErrors(error: z.ZodError): ExceptionErrors {
  const errors: ExceptionErrors = {};
  for (const { path, message } of error.issues) errors[path[0] as keyof ExceptionValues] ??= message;
  return errors;
}

/* -- Cancelling and making up a group class ------------------------------------------- */

export type CancelGroupClassValues = { date: string; startsAt: string; reason: string; makeup: boolean };

export const cancelGroupClassSchema = z.object({
  date: z.iso.date(),
  startsAt: time(HOURS_MESSAGES.startRequired),
  reason: z.string().trim().min(1, { error: HOURS_MESSAGES.reasonRequired }).max(REASON_MAX, { error: HOURS_MESSAGES.reasonTooLong }),
  makeup: z.boolean(),
});

/** With a date, when it is made up; without it, only whether it will be. */
export type MakeupValues = { makeup: boolean; date: string | null; startsAt: string | null };

export const makeupSchema = z.union([
  z.object({ makeup: z.literal(true), date: z.iso.date(), startsAt: time(HOURS_MESSAGES.startRequired) }),
  z.object({ makeup: z.boolean(), date: z.null(), startsAt: z.null() }),
]);

/* -- Changes that take a class away ---------------------------------------------------- */

/** What a change would take away: nothing happens until the admin confirms it. */
export type Affected = {
  /**
   * Booked personalized classes. `keepsClass`: only its coach leaves, and the academy assigns another one
   * (L109); the others are cancelled and their credits return.
   */
  classes: Array<PersonalizedClass & { keepsClass: boolean }>;
  /** Classes each group loses, by a closure. */
  groupClasses: Array<{ name: string; count: number }>;
  /** Groups left outside the new hours: they keep their timetable. */
  groups: Array<{ name: string; weekday: number; startsAt: string; endsAt: string }>;
};

/** Sent the second time: the classes the admin saw, and whether the group ones are made up. */
export type Confirmation = { classIds: string[]; makeup: boolean | null };
export const confirmationSchema = z
  .object({ classIds: z.array(z.string().regex(UUID)).max(2000), makeup: z.boolean().nullable() })
  .nullable();

export type ChangeResult =
  | { status: "saved" }
  | { status: "confirm"; affected: Affected }
  | { status: "error"; message?: string };

export type ConfirmableAction<V> = (values: V, confirmation: Confirmation | null) => Promise<ChangeResult>;

export const CHANGE_ERROR = "No pudimos guardar el cambio. Inténtalo de nuevo.";
export const CHANGE_FORBIDDEN = "No tienes permiso para cambiar los horarios.";
