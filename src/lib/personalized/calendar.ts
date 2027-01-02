import { addDays, isoWeekday, mondayOf } from "@/lib/attendance/dates";
import { type GroupLabelSource, compareGroupLevels, groupShortLabel } from "@/lib/training/scope";

import { type ChosenHour, type Credits, count } from "./classes";

/*
 * The calendar where a personalized class is booked (ADR-0038, L109): the days the academy opens, its
 * hours and the group classes of each one, which are only information. Whether an hour can be booked is
 * decided by the database; here it is only put in order.
 */

/** hers: she has another class then. current: the class being moved. */
export type HourState = "free" | "full" | "hers" | "current";

export type CalendarHour = {
  startsAt: string;
  state: HourState;
  /** Personalized classes of the academy then: only an admin reads it. */
  booked?: number;
};

export type CalendarDay = { date: string; hours: CalendarHour[] };
export type CalendarGroup = GroupLabelSource & { id: string; name: string };
export type CalendarGroupClass = { groupId: string; date: string; startsAt: string; endsAt: string };

export type BookingCalendar = Credits & {
  classMinutes: number;
  noticeHours: number;
  /** Personalized classes the academy gives at the same hour. */
  maxPerHour: number;
  days: CalendarDay[];
  groups: CalendarGroup[];
  groupClasses: CalendarGroupClass[];
};

/** The athlete books what is free; an admin, also an hour that is full. */
export const canPick = ({ state }: CalendarHour, isAdmin: boolean) => state === "free" || (isAdmin && state === "full");

export const openHours = (day: CalendarDay | undefined, isAdmin: boolean) =>
  day?.hours.filter((hour) => canPick(hour, isAdmin)).length ?? 0;

export const freeHours = (day: CalendarDay | undefined) => day?.hours.filter(({ state }) => state === "free").length ?? 0;

/** "6 horas libres" */
export const freeLabel = (free: number) => (free ? count(free, "hora libre", "horas libres") : "sin horas libres");

/** The choice, if it can still be made: the calendar may have been read again. */
export function findHour(calendar: BookingCalendar, pick: Pick<ChosenHour, "date" | "startsAt">, isAdmin: boolean): CalendarHour | null {
  const hour = calendar.days.find(({ date }) => date === pick.date)?.hours.find(({ startsAt }) => startsAt === pick.startsAt);
  return hour && canPick(hour, isAdmin) ? hour : null;
}

/** The day it opens on: the one of the class being moved, or the first with an hour to book. */
export function firstDay({ days }: BookingCalendar, isAdmin: boolean): string | null {
  const current = days.find(({ hours }) => hours.some(({ state }) => state === "current"));
  const open = days.find((day) => openHours(day, isAdmin) > 0);
  return (current ?? open)?.date ?? null;
}

/** Whether there is anything to book. */
export const hasOpenHours = ({ days }: BookingCalendar, isAdmin: boolean) => days.some((day) => openHours(day, isAdmin) > 0);

/** "2027-01": the months of the calendar, in order. */
export const monthsOf = ({ days }: BookingCalendar) => [...new Set(days.map(({ date }) => date.slice(0, 7)))];

/** The weeks of a month from Monday, with null where the days are of another one. */
export function monthWeeks(month: string): Array<Array<string | null>> {
  const weeks: Array<Array<string | null>> = [];
  for (let monday = mondayOf(`${month}-01`); monday.slice(0, 7) <= month; monday = addDays(monday, 7)) {
    weeks.push(
      Array.from({ length: 7 }, (_, index) => {
        const date = addDays(monday, index);
        return date.startsWith(month) ? date : null;
      }),
    );
  }
  return weeks;
}

const STEPS: Record<string, (date: string) => string> = {
  ArrowLeft: (date) => addDays(date, -1),
  ArrowRight: (date) => addDays(date, 1),
  ArrowUp: (date) => addDays(date, -7),
  ArrowDown: (date) => addDays(date, 7),
  Home: (date) => addDays(date, 1 - isoWeekday(date)),
  End: (date) => addDays(date, 7 - isoWeekday(date)),
};

const lastDay = (month: string) => monthWeeks(month).flat().findLast((day) => day !== null)!;

/** The same day of another month, or its last one when it is shorter. */
export function sameDayIn(month: string, date: string): string {
  const day = `${month}${date.slice(7)}`;
  return day > lastDay(month) ? lastDay(month) : day;
}

/** The day a key goes to, without leaving the months of the calendar; null when it is not a key of a calendar. */
export function dayForKey(key: string, date: string, months: readonly string[]): string | null {
  const index = months.indexOf(date.slice(0, 7));
  if (key === "PageUp" || key === "PageDown") {
    const month = months[index + (key === "PageUp" ? -1 : 1)];
    return month ? sameDayIn(month, date) : date;
  }
  const target = STEPS[key]?.(date);
  if (!target) return null;
  const [first, last] = [`${months[0]}-01`, lastDay(months[months.length - 1])];
  return target < first ? first : target > last ? last : target;
}

/** The groups that train at any part of an hour: "Nivel 2 tarde (Nivel 2)", "Porras". */
export function groupsAt(
  { groups, groupClasses }: Pick<BookingCalendar, "groups" | "groupClasses">,
  { date, startsAt, endsAt }: { date: string; startsAt: string; endsAt: string },
): string[] {
  const ids = new Set(
    groupClasses.filter((item) => item.date === date && item.startsAt < endsAt && startsAt < item.endsAt).map(({ groupId }) => groupId),
  );
  return groups
    .filter(({ id }) => ids.has(id))
    .toSorted((a, b) => compareGroupLevels(a, b) || a.name.localeCompare(b.name, "es"))
    .map((group) => {
      const label = groupShortLabel(group);
      return label === group.name ? label : `${group.name} (${label})`;
    });
}

/* -- Who gives a class (an admin) -------------------------------------------------------- */

export type ClassCoach = {
  id: string;
  name: string;
  /** Whether she takes personalized classes at that hour. */
  works: boolean;
  /** She has another personalized class then. */
  busy: boolean;
  groupClasses: Array<{ name: string; startsAt: string; endsAt: string }>;
};

/** What an admin reads before assigning somebody; null when she is free. Only `busy` stops it. */
export function coachWarning({ works, busy, groupClasses }: Omit<ClassCoach, "id" | "name">): string | null {
  if (busy) return "Ya tiene otra personalizada a esa hora";
  const groups = groupClasses.map(({ name, startsAt, endsAt }) => `${name}, ${startsAt} a ${endsAt}`);
  return (
    [works ? null : "No trabaja a esa hora", groups.length ? `Tiene clase de grupo: ${groups.join("; ")}` : null]
      .filter(Boolean)
      .join(". ") || null
  );
}
