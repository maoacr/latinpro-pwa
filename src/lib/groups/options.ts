import { type GroupLevels, admitsLevel } from "@/lib/training/scope";

import type { Slot } from "./week";

/** A discipline, modality and level: what an enrollment and a package are of (ADR-0009). */
export type TrainingScope = { disciplineId: string; modality: string; level: number | null };

/** What a form needs to offer a group. */
export type GroupOption = GroupLevels & {
  id: string;
  name: string;
  disciplineId: string;
  slots: readonly Slot[];
};

/** Whether an athlete of that scope can be in the group. Mirrors public.group_admits (L84). */
export function groupAdmits(group: GroupLevels & { disciplineId: string }, scope: TrainingScope): boolean {
  return group.disciplineId === scope.disciplineId && admitsLevel(group, scope);
}

/** Only what crosses to the browser: no coach nor discipline name. */
export function toGroupOption({ id, name, disciplineId, levels, recreational, slots }: GroupOption): GroupOption {
  return { id, name, disciplineId, levels, recreational, slots };
}
