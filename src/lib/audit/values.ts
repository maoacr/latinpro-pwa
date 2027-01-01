import { bogotaDate, isDate, longDay } from "@/lib/attendance/dates";
import { formatPriceCop } from "@/lib/catalog/packages-schema";
import { type Slot, isWeekday } from "@/lib/groups/week";
import { type PersonName, fullName } from "@/lib/people/full-name";
import { monthName } from "@/lib/plans/plan-choice";
import { MODALITIES, groupLevelsLabel, levelLabel } from "@/lib/training/scope";

import { type AuditPage, type Fields } from "./step";

/*
 * How each value of the log is written. The log keeps rows as they were on that day, maybe with
 * columns that have changed since: a value that is not what it should be is left out.
 */

/** What the describers need besides the rows. */
export type AuditContext = Pick<AuditPage, "names"> & {
  withoutLevels: ReadonlySet<string>;
  /** "YYYY-MM-DD" of Bogotá: days of another year say which one. */
  today: string;
};

/** Writes one value, or null when there is none. */
export type Format = (value: unknown, context: AuditContext) => string | null;

export const text: Format = (value) => (typeof value === "string" && value.trim() ? value.trim() : null);
export const number: Format = (value) => (typeof value === "number" ? String(value) : null);
/** "$180.000" */
export const price: Format = (value) => (typeof value === "number" ? formatPriceCop(value) : null);
export const yesNo: Format = (value) => (typeof value === "boolean" ? (value ? "Sí" : "No") : null);
/** Of an id: what it is called. */
export const name: Format = (value, { names }) => (typeof value === "string" ? (names[value] ?? null) : null);

export const clock = (value: unknown) => (typeof value === "string" ? value.slice(0, 5) : "");

const lowerFirst = (value: string) => value.charAt(0).toLowerCase() + value.slice(1);

/** "lunes 12 de enero", with the year when it is not this one. */
export const day: Format = (value, { today }) => {
  const date = typeof value === "string" ? value.slice(0, 10) : "";
  if (!isDate(date)) return null;
  const year = date.slice(0, 4);
  return `${lowerFirst(longDay(date))}${year === today.slice(0, 4) ? "" : ` de ${year}`}`;
};

/** "enero de 2027" */
export const month: Format = (value) => (typeof value === "string" ? `${monthName(value)} de ${value.slice(0, 4)}` : null);

/** "12 ene, 16:05", with the year when it is not this one. */
export function moment(at: string, today: string): string {
  const date = new Date(at);
  return new Intl.DateTimeFormat("es-CO", {
    timeZone: "America/Bogota",
    day: "numeric",
    month: "short",
    ...(bogotaDate(date).slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/** "lunes 12 de enero, 15:30" */
export function classMoment(date: unknown, startsAt: unknown, context: AuditContext): string | null {
  const label = day(date, context);
  return label ? [label, clock(startsAt)].filter(Boolean).join(", ") : null;
}

/** "Nivel 2"; without levels, the discipline. */
export function level({ modality, level: value, discipline_id: discipline }: Fields, context: AuditContext): string | null {
  if (typeof discipline === "string" && context.withoutLevels.has(discipline)) return name(discipline, context);
  const known = MODALITIES.find((option) => option === modality);
  return known ? levelLabel({ modality: known, level: typeof value === "number" ? value : null }) : null;
}

/** Levels of a group. Before L84 a group had only one. */
export function groupLevels(group: Fields, context: AuditContext): string | null {
  if (!Array.isArray(group.levels)) return level(group, context);
  if (typeof group.discipline_id === "string" && context.withoutLevels.has(group.discipline_id)) {
    return name(group.discipline_id, context);
  }
  const levels = group.levels.filter((value): value is number => typeof value === "number");
  return groupLevelsLabel({ levels, recreational: group.recreational === true }) || null;
}

/** The names of a person, in the order of the forms. */
export function personName(fields: Fields): string | null {
  const part = (key: string) => (typeof fields[key] === "string" ? (fields[key] as string) : null);
  const parts: PersonName = {
    firstName: part("first_name") ?? "",
    secondName: part("second_name"),
    firstSurname: part("first_surname") ?? "",
    secondSurname: part("second_surname"),
  };
  return fullName(parts) || null;
}

export function slot({ weekday, starts_at: startsAt, ends_at: endsAt }: Fields): Slot | null {
  return typeof weekday === "number" && isWeekday(weekday)
    ? { weekday, startsAt: clock(startsAt), endsAt: clock(endsAt) }
    : null;
}
