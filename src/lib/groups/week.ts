/*
 * The training week (ADR-0010): ISO weekdays (1 = Monday … 7 = Sunday, as stored in
 * public.schedules) and local times "HH:MM" (America/Bogota, ADR-0011).
 */

export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type Slot = {
  weekday: Weekday;
  /** "HH:MM", 24 h. */
  startsAt: string;
  endsAt: string;
};

/** Every day of the week: the artboards draw Lun-Vie, the schedule allows the seven. */
export const WEEKDAYS: ReadonlyArray<{ value: Weekday; short: string; name: string }> = [
  { value: 1, short: "Lun", name: "Lunes" },
  { value: 2, short: "Mar", name: "Martes" },
  { value: 3, short: "Mié", name: "Miércoles" },
  { value: 4, short: "Jue", name: "Jueves" },
  { value: 5, short: "Vie", name: "Viernes" },
  { value: 6, short: "Sáb", name: "Sábado" },
  { value: 7, short: "Dom", name: "Domingo" },
];

export function weekdayName(weekday: Weekday): string {
  return WEEKDAYS[weekday - 1].name;
}

export function isWeekday(value: number): value is Weekday {
  return Number.isInteger(value) && value >= 1 && value <= 7;
}

const BOGOTA_WEEKDAY = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Bogota",
  weekday: "short",
});
const ISO_WEEKDAY: Record<string, Weekday> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

/** Weekday in Bogotá at `now`. */
export function bogotaWeekday(now: Date): Weekday {
  return ISO_WEEKDAY[BOGOTA_WEEKDAY.format(now)];
}

/** Whether two slots share any time on the same day; back-to-back classes do not. */
export function slotsOverlap(a: Slot, b: Slot): boolean {
  return a.weekday === b.weekday && a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

/** Chronological order within the week. */
export function compareSlots(a: Slot, b: Slot): number {
  return a.weekday - b.weekday || a.startsAt.localeCompare(b.startsAt) || a.endsAt.localeCompare(b.endsAt);
}

const LIST = new Intl.ListFormat("es", { type: "conjunction" });

/** The days of the slots that share the same hours, in week order: ["martes y jueves", "16:00"]. */
function daysByHours(slots: readonly Slot[], hoursOf: (slot: Slot) => string): Array<[days: string, hours: string]> {
  const days = new Map<string, string[]>();
  for (const slot of slots.toSorted(compareSlots)) {
    const hours = hoursOf(slot);
    days.set(hours, [...(days.get(hours) ?? []), weekdayName(slot.weekday).toLowerCase()]);
  }
  return [...days].map(([hours, names]) => [LIST.format(names), hours]);
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "Martes y jueves · 16:00": days with the same start time together, in week order. */
export const scheduleLabel = (slots: readonly Slot[]): string =>
  capitalize(daysByHours(slots, ({ startsAt }) => startsAt).map((part) => part.join(" · ")).join(", "));

/** "Martes y jueves de 16:00 a 18:00, sábado de 10:00 a 12:00" */
export const timetableLabel = (slots: readonly Slot[]): string =>
  capitalize(daysByHours(slots, ({ startsAt, endsAt }) => `de ${startsAt} a ${endsAt}`).map((part) => part.join(" ")).join(", "));
