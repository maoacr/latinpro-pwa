import type { ClassRef } from "@/lib/attendance/classes";
import { addDays, isoWeekday, longDay } from "@/lib/attendance/dates";
import type { Slot, Weekday } from "@/lib/groups/week";
import { type GroupClassChange, type HoursException, makeupLabel } from "@/lib/hours/hours";
import type { PersonalizedClass } from "@/lib/personalized/classes";
import { type GroupLevels, compareGroupLevels } from "@/lib/training/scope";

/*
 * A week with its dates, the same for the three roles (ADR-0010, ADR-0038): the timetable of
 * the groups with what changed on each date (closures, cancelled classes and make-ups) and
 * the personalized classes. Who may read each thing is decided by the database; here it is
 * only put in order. Same rules as public.attendance_classes.
 */

export type AgendaGroup = GroupLevels & { id: string; name: string; slots: readonly Slot[] };

export type GroupClassState = "usual" | "cancelled" | "makeup";

/** One class of a group on a date. */
export type GroupEntry<G> = {
  group: G;
  date: string;
  startsAt: string;
  endsAt: string;
  state: GroupClassState;
  /** Why it was cancelled. */
  reason: string | null;
  /** The cancelled class, of itself or of the one it makes up; null when nothing changed. */
  change: GroupClassChange | null;
};

/** What happens at the same hours of a day: its groups in a single card (L65), or personalized classes. */
export type AgendaBlock<G> = { key: string; startsAt: string; endsAt: string } & (
  | { kind: "group"; entries: GroupEntry<G>[] }
  | { kind: "personalized"; classes: PersonalizedClass[] }
);

export type AgendaDay<G> = {
  /** "YYYY-MM-DD" */
  date: string;
  weekday: Weekday;
  /** Closures and extra hours of the academy on this date. */
  exceptions: HoursException[];
  blocks: AgendaBlock<G>[];
};

export type AgendaSource<G> = {
  groups: readonly G[];
  /** From the Monday of the week on. */
  changes: readonly GroupClassChange[];
  /** Of the academy. */
  exceptions: readonly HoursException[];
  personalized: readonly PersonalizedClass[];
};

type Hours = { startsAt: string; endsAt: string };

const byHours = (a: Hours, b: Hours) => a.startsAt.localeCompare(b.startsAt) || a.endsAt.localeCompare(b.endsAt);

export const exceptionsOn = (exceptions: readonly HoursException[], date: string) =>
  exceptions.filter(({ fromDate, toDate }) => fromDate <= date && date <= toDate);

/** The closure that takes any part of those hours. */
const closureOf = (exceptions: readonly HoursException[], { startsAt, endsAt }: Hours) =>
  exceptions.find(
    (item) =>
      item.kind === "closed" &&
      (item.startsAt === null || item.endsAt === null || (item.startsAt < endsAt && startsAt < item.endsAt)),
  );

function groupEntriesOn<G extends AgendaGroup>(source: AgendaSource<G>, date: string, today: string): GroupEntry<G>[] {
  const closures = exceptionsOn(source.exceptions, date);
  const cancelled = source.changes.filter((change) => change.date === date);
  const isCancelled = (group: G, { startsAt }: Slot) =>
    cancelled.some((change) => change.groupId === group.id && change.startsAt === startsAt);

  return source.groups.flatMap((group): GroupEntry<G>[] => [
    ...group.slots
      .filter((slot) => slot.weekday === isoWeekday(date) && !isCancelled(group, slot))
      .map(({ startsAt, endsAt }): GroupEntry<G> => {
        // A group created after the closure has no cancelled class, and does not train either.
        // Closing the rest of today leaves the classes that already started.
        const closure = date > today ? closureOf(closures, { startsAt, endsAt }) : undefined;
        const state = closure ? "cancelled" : "usual";
        return { group, date, startsAt, endsAt, state, reason: closure?.reason ?? null, change: null };
      }),
    ...cancelled
      .filter(({ groupId }) => groupId === group.id)
      .map((change): GroupEntry<G> => ({
        group,
        date,
        startsAt: change.startsAt,
        endsAt: change.endsAt,
        state: "cancelled",
        reason: change.reason,
        change,
      })),
    ...source.changes.flatMap((change): GroupEntry<G>[] =>
      change.groupId === group.id && change.makeupDate === date && change.makeupStartsAt && change.makeupEndsAt
        ? [{
            group,
            date,
            startsAt: change.makeupStartsAt,
            endsAt: change.makeupEndsAt,
            state: "makeup",
            reason: null,
            change,
          }]
        : [],
    ),
  ]);
}

/** Items with the same hours together, keeping their order. */
function byBlock<T extends Hours>(items: readonly T[]): Array<Hours & { items: T[] }> {
  const blocks = new Map<string, Hours & { items: T[] }>();
  for (const item of items) {
    const { startsAt, endsAt } = item;
    const key = `${startsAt}-${endsAt}`;
    const block = blocks.get(key) ?? { startsAt, endsAt, items: [] };
    block.items.push(item);
    blocks.set(key, block);
  }
  return [...blocks.values()];
}

/** Prenivel first, then the levels in order, then what has no level. */
const compareGroups = (a: AgendaGroup, b: AgendaGroup) =>
  compareGroupLevels(a, b) || a.name.localeCompare(b.name, "es");

function agendaDay<G extends AgendaGroup>(source: AgendaSource<G>, date: string, today: string): AgendaDay<G> {
  const entries = groupEntriesOn(source, date, today).sort((a, b) => compareGroups(a.group, b.group));
  // The cancelled ones free their hour: they are read in the changes and in their lists.
  const booked = source.personalized
    .filter((item) => item.date === date && item.status === "scheduled")
    .sort((a, b) => a.athleteName.localeCompare(b.athleteName, "es"));
  const blocks: AgendaBlock<G>[] = [
    ...byBlock(entries).map(({ startsAt, endsAt, items }) => ({
      kind: "group" as const, key: `grupo-${startsAt}-${endsAt}`, startsAt, endsAt, entries: items,
    })),
    ...byBlock(booked).map(({ startsAt, endsAt, items }) => ({
      kind: "personalized" as const, key: `personalizada-${startsAt}-${endsAt}`, startsAt, endsAt, classes: items,
    })),
  ];
  return {
    date,
    weekday: isoWeekday(date) as Weekday,
    exceptions: exceptionsOn(source.exceptions, date),
    // Sorting is stable: at the same hours, the groups go before the personalized classes.
    blocks: blocks.sort(byHours),
  };
}

/** The seven days from `monday`; `today` in Bogotá. */
export function weekAgenda<G extends AgendaGroup>(
  source: AgendaSource<G>,
  { monday, today }: { monday: string; today: string },
): AgendaDay<G>[] {
  return Array.from({ length: 7 }, (_, index) => agendaDay(source, addDays(monday, index), today));
}

/** The classes of the groups of some days, in order. */
export const groupEntries = <G>(days: readonly AgendaDay<G>[]): GroupEntry<G>[] =>
  days.flatMap(({ blocks }) => blocks.flatMap((block) => (block.kind === "group" ? block.entries : [])));

/** One class of a group; null when it has none at that hour. */
export function findGroupClass<G extends AgendaGroup>(
  source: AgendaSource<G>,
  { groupId, date, startsAt }: ClassRef,
  today: string,
): GroupEntry<G> | null {
  const entries = groupEntriesOn(source, date, today);
  return entries.find((entry) => entry.group.id === groupId && entry.startsAt === startsAt) ?? null;
}

export type CoachEntries<G> = { coachId: string; coachName: string; entries: GroupEntry<G>[] };

/** The groups of a block by coach, sorted by the coach's name. */
export function entriesByCoach<G extends { coachId: string; coachName: string }>(
  entries: readonly GroupEntry<G>[],
): CoachEntries<G>[] {
  const coaches = new Map<string, CoachEntries<G>>();
  for (const entry of entries) {
    const { coachId, coachName } = entry.group;
    const coach = coaches.get(coachId) ?? { coachId, coachName, entries: [] };
    coach.entries.push(entry);
    coaches.set(coachId, coach);
  }
  return [...coaches.values()].sort((a, b) => a.coachName.localeCompare(b.coachName, "es"));
}

/* -- Words ---------------------------------------------------------------------------- */

/**
 * What changed in a class, a line each: why and what comes instead, or which one it makes up.
 * `said`: reasons already on the screen, as the one of a closure over its classes.
 */
export function entryNotes({ state, reason, change }: GroupEntry<unknown>, said: ReadonlyArray<string | null> = []): string[] {
  if (state === "makeup" && change) return [`Repone la clase del ${lowerFirst(longDay(change.date))}`];
  if (state !== "cancelled") return [];
  return [
    reason && !said.includes(reason) ? `Motivo: ${reason}` : null,
    change ? makeupLabel(change) : null,
  ].filter((line) => line !== null);
}

export const STATE_LABEL: Record<Exclude<GroupClassState, "usual">, string> = {
  cancelled: "Cancelada",
  makeup: "Reposición",
};

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
