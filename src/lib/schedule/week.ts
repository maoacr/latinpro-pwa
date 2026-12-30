import { addDays, dayAndMonth, isDate, isoWeekday, mondayOf } from "@/lib/attendance/dates";
import { DAY_PARAM } from "@/lib/groups/schema";
import { WEEKDAYS, type Weekday } from "@/lib/groups/week";

/*
 * Which week a schedule shows. It goes from this week to the last one with bookable days
 * (this month and the next, ADR-0038). There are no past weeks: the timetable keeps no
 * history, so an old week would show classes that never happened.
 */

export const WEEK_PARAM = "semana";

const LAST_WEEK_DAYS = 62;

type Param = string | string[] | undefined;
export const single = (value: Param) => (Array.isArray(value) ? value[0] : value);

export const lastMonday = (today: string) => mondayOf(addDays(today, LAST_WEEK_DAYS));

/** The Monday asked for in the address, or the one of this week. */
export function parseWeek(value: Param, today: string): string {
  const current = mondayOf(today);
  const date = single(value) ?? "";
  if (!isDate(date)) return current;
  const monday = mondayOf(date);
  return monday < current || monday > lastMonday(today) ? current : monday;
}

/** The day a week opens on: today in this week, Monday in the following ones. */
export const defaultDay = (monday: string, today: string): Weekday =>
  monday === mondayOf(today) ? (isoWeekday(today) as Weekday) : 1;

export type WeekState = {
  monday: string;
  /** "YYYY-MM-DD" in Bogotá. */
  today: string;
  /** The rest of the address: the open view, the filter. */
  params?: Readonly<Record<string, string | undefined>>;
};

/** Address of a week and one of its days; this week goes without its date. */
export function weekHref(path: string, { monday, today, params = {} }: WeekState, day?: Weekday): string {
  const query = new URLSearchParams(
    Object.entries({
      ...params,
      [WEEK_PARAM]: monday === mondayOf(today) ? undefined : monday,
      [DAY_PARAM]: day === undefined ? undefined : String(day),
    }).filter((entry): entry is [string, string] => entry[1] !== undefined),
  ).toString();
  return query ? `${path}?${query}` : path;
}

/** "4 al 10 de enero" or "28 de diciembre al 3 de enero" */
export function weekLabel(monday: string): string {
  const sunday = addDays(monday, 6);
  const sameMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  return `${sameMonth ? Number(monday.slice(8)) : dayAndMonth(monday)} al ${dayAndMonth(sunday)}`;
}

/** "Lun" and 28 */
export const shortDay = (date: string) => ({
  short: WEEKDAYS[isoWeekday(date) - 1].short,
  number: Number(date.slice(8)),
});
