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

/* -- Groups: one or more levels (ADR-0010, L84) ------------------------------------- */

/** What a group admits, as it is stored: its levels in order and whether it takes Recreativo. */
export type GroupLevels = { levels: readonly number[]; recreational: boolean };

export function admitsLevel(
  { levels, recreational }: GroupLevels,
  { modality, level }: { modality: string; level: number | null },
): boolean {
  return modality === "recreational" ? recreational : level !== null && levels.includes(level);
}

/** "Nivel 2", "Niveles 2 y 3", "Niveles 2, 3 y 5" or, for three or more in a row, "Niveles 2 a 5". */
function numberedLevelsLabel(levels: readonly number[]): string {
  if (levels.length === 1) return levelName(levels[0]);
  const last = levels[levels.length - 1];
  if (levels.length > 2 && last - levels[0] === levels.length - 1) return `Niveles ${levels[0]} a ${last}`;
  return `Niveles ${levels.slice(0, -1).join(", ")} y ${last}`;
}

/** "Prenivel, Niveles 1 a 3, Recreativo". */
export function groupLevelsLabel({ levels, recreational }: GroupLevels): string {
  const numbered = levels.filter((level) => level !== PRELEVEL);
  return [
    levels.includes(PRELEVEL) ? levelName(PRELEVEL) : null,
    numbered.length ? numberedLevelsLabel(numbered) : null,
    recreational ? MODALITY_LABEL.recreational : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** A group ready to be named. */
export type GroupLabelSource = GroupLevels & { discipline: string; hasLevels: boolean };

/** Its levels; null in a discipline without levels. */
export function groupLevelLabel(source: Omit<GroupLabelSource, "discipline">): string | null {
  return source.hasLevels ? groupLevelsLabel(source) : null;
}

/** "Niveles 2 a 5" or, without levels, the discipline: "Porras". */
export function groupShortLabel(source: GroupLabelSource): string {
  return groupLevelLabel(source) ?? source.discipline;
}

/** Groups by their first level; the ones that are only Recreativo go last. */
export function compareGroupLevels(a: GroupLevels, b: GroupLevels): number {
  return compareLevels(a.levels[0] ?? null, b.levels[0] ?? null);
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

/** The levels a group can take, in the order they are shown: Prenivel, "Nivel 1" to "Nivel 5" and Recreativo. */
export const GROUP_LEVEL_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  ...LEVELS.map((level) => ({ value: String(level), label: levelName(level) })),
  { value: "recreational", label: MODALITY_LABEL.recreational },
];

/** The chosen options as they are stored, in order; what is not a level is left out. */
export function toGroupLevels(values: readonly string[]): GroupLevels & { levels: number[] } {
  return {
    levels: LEVELS.filter((level) => values.includes(String(level))),
    recreational: values.includes("recreational"),
  };
}

/** The options of a stored group. */
export function toGroupLevelValues({ levels, recreational }: GroupLevels): string[] {
  return [...levels.map(String), ...(recreational ? ["recreational"] : [])];
}

/** changeScope for a group: a discipline without levels is stored as recreational (L65). */
export function changeGroupDiscipline<V extends { disciplineId: string; levels: string[] }>(
  values: V,
  disciplineId: string,
  disciplines: readonly DisciplineOption[],
): V {
  const next = { ...values, disciplineId };
  if (!asksModality(disciplines, disciplineId)) return { ...next, levels: ["recreational"] };
  return asksModality(disciplines, values.disciplineId) ? next : { ...next, levels: [] };
}
