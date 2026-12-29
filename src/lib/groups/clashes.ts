import { type ClassEntry, type Slot, type Weekday, WEEKDAYS, classesOn, slotsOverlap } from "./week";

/*
 * Schedule clashes (brief §6.5, ADR-0036): there are no rooms, so what clashes is a coach
 * with two classes at the same time. It is a warning: the admin may have a reason, such
 * as two levels that train together.
 */

type CoachedGroup = { id: string; name: string; coachId: string; coachName: string; slots: readonly Slot[] };

export type CoachClash<G> = {
  coachName: string;
  weekday: Weekday;
  /** When both classes are running: the start of the later one. */
  time: string;
  classes: [ClassEntry<G>, ClassEntry<G>];
};

const laterStart = (a: Slot, b: Slot) => (a.startsAt > b.startsAt ? a.startsAt : b.startsAt);

/** Pairs of classes of a weekday that the same coach gives at the same time. */
export function clashesOn<G extends CoachedGroup>(groups: readonly G[], weekday: Weekday): CoachClash<G>[] {
  const classes = classesOn(groups, weekday);
  return classes.flatMap((a, index) =>
    classes
      .slice(index + 1)
      .filter((b) => a.group.coachId === b.group.coachId && slotsOverlap(a.slot, b.slot))
      .map((b) => ({
        coachName: a.group.coachName,
        weekday,
        time: laterStart(a.slot, b.slot),
        classes: [a, b] as [ClassEntry<G>, ClassEntry<G>],
      })),
  );
}

/** Identifies a class of the week. */
export const classKey = ({ group, slot }: ClassEntry<{ id: string }>) =>
  `${group.id}-${slot.weekday}-${slot.startsAt}`;

/** Keys of every class of the week that clashes with another. */
export function clashingClasses(groups: readonly CoachedGroup[]): ReadonlySet<string> {
  return new Set(
    WEEKDAYS.flatMap(({ value }) => clashesOn(groups, value)).flatMap(({ classes }) => classes.map(classKey)),
  );
}

/** A slot already taken by a coach in another group. */
export type BusySlot = { coachId: string; slot: Slot };

/** Slots taken by the coaches of every group except the one being edited. */
export function busySlots(groups: readonly CoachedGroup[], exceptGroupId: string | null = null): BusySlot[] {
  return groups
    .filter((group) => group.id !== exceptGroupId)
    .flatMap((group) => group.slots.map((slot) => ({ coachId: group.coachId, slot })));
}

/** Days and times at which the coach already has another class, without repeats. */
export function coachBusyAt(
  coachId: string,
  slots: readonly Slot[],
  busy: readonly BusySlot[],
): Array<{ weekday: Weekday; time: string }> {
  const taken = busy.filter((entry) => entry.coachId === coachId);
  const found = new Map<string, { weekday: Weekday; time: string }>();
  for (const slot of slots) {
    for (const other of taken) {
      if (!slotsOverlap(slot, other.slot)) continue;
      const time = laterStart(slot, other.slot);
      found.set(`${slot.weekday}-${time}`, { weekday: slot.weekday, time });
    }
  }
  return [...found.values()];
}
