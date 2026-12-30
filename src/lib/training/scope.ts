/*
 * What an athlete trains (ADR-0008, ADR-0009, L65): a discipline and, when the discipline
 * has levels, a modality and its level. Gymnastics has "Competitivo", with Prenivel and
 * levels 1 to 5, and "Recreativo", without levels. Porras is a single group: it has
 * neither, is stored as recreational and shows only its name.
 *
 * The one place that names a level and knows which ones exist: forms, filters, lists and
 * schedules use it.
 */

export const MODALITIES = ["competitive", "recreational"] as const;
export type Modality = (typeof MODALITIES)[number];

export const MODALITY_LABEL: Record<Modality, string> = {
  competitive: "Competitivo",
  recreational: "Recreativo",
};

/** Prenivel, stored as level 0, comes before level 1. */
export const PRELEVEL = 0;
export const LEVELS = [PRELEVEL, 1, 2, 3, 4, 5] as const;

/** "Prenivel" or "Nivel 2". */
export function levelName(level: number): string {
  return level === PRELEVEL ? "Prenivel" : `Nivel ${level}`;
}

/** The level of a form or address value, or null when it is not one. "" is not Prenivel. */
export function parseLevel(value: string): number | null {
  return LEVELS.find((level) => String(level) === value.trim()) ?? null;
}

export type ModalityAndLevel = { modality: Modality; level: number | null };

/** "Prenivel", "Nivel 2" or "Recreativo". */
export function levelLabel({ modality, level }: ModalityAndLevel): string {
  return level === null ? MODALITY_LABEL[modality] : levelName(level);
}

/** Something that belongs to a discipline, modality and level, ready to be named. */
export type TrainingLabelSource = ModalityAndLevel & { discipline: string; hasLevels: boolean };

/** Its level or modality; null in a discipline without levels. */
export function scopeLevelLabel(source: Omit<TrainingLabelSource, "discipline">): string | null {
  return source.hasLevels ? levelLabel(source) : null;
}

/** "Nivel 2", "Recreativo" or, without levels, the discipline: "Porras". */
export function scopeShortLabel(source: TrainingLabelSource): string {
  return scopeLevelLabel(source) ?? source.discipline;
}

/** "Nivel 2 · Gimnasia artística" or "Porras". */
export function scopeLabel(source: TrainingLabelSource): string {
  return [scopeLevelLabel(source), source.discipline].filter(Boolean).join(" · ");
}

/** Prenivel first, then the levels in order, then what has no level. */
export function compareLevels(a: number | null, b: number | null): number {
  const rank = (level: number | null) => level ?? LEVELS.length;
  return rank(a) - rank(b);
}

/* -- Forms: discipline, modality and level depend on each other -------------------- */

export type DisciplineOption = { id: string; name: string; hasLevels: boolean };

export type ScopeFormValues = { disciplineId: string; modality: string; level: string };

/** Whether to ask modality and level: only a discipline without levels skips them. */
export function asksModality(disciplines: readonly DisciplineOption[], disciplineId: string): boolean {
  return disciplines.find(({ id }) => id === disciplineId)?.hasLevels ?? true;
}

/**
 * The values after changing one of the three fields. What the admin can no longer see
 * never stays behind: it would be submitted unseen.
 */
export function changeScope<V extends ScopeFormValues>(
  values: V,
  field: keyof ScopeFormValues,
  value: string,
  disciplines: readonly DisciplineOption[],
): V {
  const next = { ...values, [field]: value };
  if (field === "modality" && value !== "competitive") return { ...next, level: "" };
  if (field !== "disciplineId") return next;
  if (!asksModality(disciplines, value)) return { ...next, modality: "recreational", level: "" };
  return asksModality(disciplines, values.disciplineId) ? next : { ...next, modality: "", level: "" };
}
