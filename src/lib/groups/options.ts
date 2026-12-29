import type { Modality } from "@/lib/athletes/schema";

import type { Slot } from "./week";

/** A discipline, modality and level: what an enrollment, a group and a package share (ADR-0010). */
export type TrainingScope = { disciplineId: string; modality: string; level: number | null };

/** What a form needs to offer a group. */
export type GroupOption = {
  id: string;
  name: string;
  disciplineId: string;
  modality: Modality;
  level: number | null;
  slots: readonly Slot[];
};

export function sameScope(a: TrainingScope, b: TrainingScope): boolean {
  return a.disciplineId === b.disciplineId && a.modality === b.modality && a.level === b.level;
}

/** Only what crosses to the browser: no coach nor discipline name. */
export function toGroupOption({ id, name, disciplineId, modality, level, slots }: GroupOption): GroupOption {
  return { id, name, disciplineId, modality, level, slots };
}
