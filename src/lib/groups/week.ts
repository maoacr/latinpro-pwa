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

export type ClassEntry<G> = { group: G; slot: Slot };

/** Classes of a weekday across groups, by start time and then by group name. */
export function classesOn<G extends { name: string; slots: readonly Slot[] }>(
  groups: readonly G[],
  weekday: Weekday,
): ClassEntry<G>[] {
  return groups
    .flatMap((group) => group.slots.filter((slot) => slot.weekday === weekday).map((slot) => ({ group, slot })))
    .sort((a, b) => compareSlots(a.slot, b.slot) || a.group.name.localeCompare(b.group.name, "es"));
}

const LIST = new Intl.ListFormat("es", { type: "conjunction" });

/** "Martes y jueves · 16:00": days with the same start time together, in week order. */
export function scheduleLabel(slots: readonly Slot[]): string {
  const daysByStart = new Map<string, string[]>();
  for (const slot of slots.toSorted(compareSlots)) {
    daysByStart.set(slot.startsAt, [...(daysByStart.get(slot.startsAt) ?? []), weekdayName(slot.weekday).toLowerCase()]);
  }
  const text = [...daysByStart].map(([startsAt, days]) => `${LIST.format(days)} · ${startsAt}`).join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
