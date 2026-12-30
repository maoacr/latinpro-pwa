import { compareLevels } from "@/lib/training/scope";

import { type Slot, type Weekday, classesOn } from "./week";

/*
 * Classes that run at the same time, shown together (L65). At the academy most levels
 * train in the same hours and one coach can lead several of them at once: that is normal,
 * so a schedule shows one block per time with its groups inside, not a list of repeated
 * hours.
 */

type ScheduledGroup = { id: string; name: string; level: number | null; slots: readonly Slot[] };

export type ClassBlock<G> = {
  /** Unique within its day. */
  key: string;
  startsAt: string;
  endsAt: string;
  /** Prenivel first, then the levels in order, then what has no level. */
  groups: G[];
};

/** Blocks of a weekday in chronological order: same start and same end. */
export function blocksOn<G extends ScheduledGroup>(groups: readonly G[], weekday: Weekday): ClassBlock<G>[] {
  const blocks = new Map<string, ClassBlock<G>>();
  for (const { group, slot } of classesOn(groups, weekday)) {
    const key = `${slot.startsAt}-${slot.endsAt}`;
    const block = blocks.get(key) ?? { key, startsAt: slot.startsAt, endsAt: slot.endsAt, groups: [] };
    block.groups.push(group);
    blocks.set(key, block);
  }
  // classesOn sorts by time and name, and sorting is stable: the name decides ties.
  return [...blocks.values()].map((block) => ({
    ...block,
    groups: block.groups.toSorted((a, b) => compareLevels(a.level, b.level)),
  }));
}

export type CoachGroups<G> = { coachId: string; coachName: string; groups: G[] };

/** The groups of a block by coach, sorted by the coach's name. */
export function groupsByCoach<G extends { coachId: string; coachName: string }>(
  groups: readonly G[],
): CoachGroups<G>[] {
  const coaches = new Map<string, CoachGroups<G>>();
  for (const group of groups) {
    const { coachId, coachName } = group;
    const entry = coaches.get(coachId) ?? { coachId, coachName, groups: [] };
    entry.groups.push(group);
    coaches.set(coachId, entry);
  }
  return [...coaches.values()].sort((a, b) => a.coachName.localeCompare(b.coachName, "es"));
}

/** "15:30 a 17:30" */
export function timeRange({ startsAt, endsAt }: { startsAt: string; endsAt: string }): string {
  return `${startsAt} a ${endsAt}`;
}

/** "1 deportista", "12 deportistas" */
export function athleteCount(count: number): string {
  return count === 1 ? "1 deportista" : `${count} deportistas`;
}

/** "3 grupos · 24 deportistas" */
export function blockSummary(groups: ReadonlyArray<{ athletes: number }>): string {
  const total = groups.reduce((sum, { athletes }) => sum + athletes, 0);
  return `${groups.length === 1 ? "1 grupo" : `${groups.length} grupos`} · ${athleteCount(total)}`;
}
