import { z } from "zod";

import { formatEffectiveDate } from "@/lib/athletes/level-history";

/*
 * Injuries an athlete has or had (ADR-0022, L104): a name and a date with what she remembers, so
 * her coach knows how long ago it was. Shared by the forms, the server and who reads them.
 */

/** `date`: "2024", "2024-03" or "2024-03-12". */
export type Injury = { name: string; date: string };

/** An injury as it is written in the form. */
export type InjuryValues = { name: string; month: string; year: string; day: string };
export type InjuryField = keyof InjuryValues;

/** The same limits as health_data_check_injuries(). */
export const MAX_INJURIES = 20;
const MAX_NAME = 120;
const OLDEST_YEAR = 1900;

/** A month she does not remember is an answer: an empty one is a field she skipped. */
export const UNKNOWN_MONTH = "unknown";

export const EMPTY_INJURY: InjuryValues = { name: "", month: "", year: "", day: "" };

export const INJURY_MESSAGES = {
  nameRequired: "Escribe el nombre de la lesión.",
  nameTooLong: `Escribe máximo ${MAX_NAME} caracteres.`,
  monthRequired: "Elige el mes, o que no lo recuerdas.",
  yearRequired: "Elige el año.",
  dateInvalid: "Revisa la fecha.",
  future: "La fecha no puede ser futura.",
  beforeBirth: "La fecha no puede ser anterior al nacimiento.",
} as const;

const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
] as const;

const twoDigits = (value: number) => String(value).padStart(2, "0");

/* -- Options of the form ------------------------------------------------------------- */

export const MONTH_OPTIONS = [
  ...MONTHS.map((label, index) => ({ value: twoDigits(index + 1), label: label as string })),
  { value: UNKNOWN_MONTH, label: "No lo recuerdo" },
];

/** From this year back to the one she was born in. */
export function yearOptions(today: string, birthDate: string | null): string[] {
  const last = Number(today.slice(0, 4));
  const first = birthDate ? Number(birthDate.slice(0, 4)) : OLDEST_YEAR;
  return Array.from({ length: Math.max(last - first, 0) + 1 }, (_, index) => String(last - index));
}

/** None until there is a month; without a year, February has 29. */
export function dayOptions({ month, year }: Pick<InjuryValues, "month" | "year">): string[] {
  if (!month || month === UNKNOWN_MONTH) return [];
  const days = new Date(Date.UTC(Number(year || 2000), Number(month), 0)).getUTCDate();
  return Array.from({ length: days }, (_, index) => twoDigits(index + 1));
}

/** Changes one field; a day that the new month does not have is left empty. */
export function changeInjury(injury: InjuryValues, field: InjuryField, value: string): InjuryValues {
  const next = { ...injury, [field]: value };
  return dayOptions(next).includes(next.day) ? next : { ...next, day: "" };
}

/* -- Between the form and the database ------------------------------------------------ */

export function toInjury({ name, month, year, day }: InjuryValues): Injury {
  const parts = month === UNKNOWN_MONTH ? [year] : [year, month, day];
  return { name: name.trim(), date: parts.filter(Boolean).join("-") };
}

export function toInjuryValues({ name, date }: Injury): InjuryValues {
  const [year, month = UNKNOWN_MONTH, day = ""] = date.split("-");
  return { name, month, year, day };
}

/** The most recent first. Of the same year or month, the ones with less detail go last. */
export const byMostRecent = (injuries: readonly Injury[]): Injury[] =>
  [...injuries].sort((a, b) => (a.date === b.date ? a.name.localeCompare(b.name, "es") : a.date < b.date ? 1 : -1));

const saved = z.array(z.object({ name: z.string(), date: z.string() }));

/** What the database keeps, always with the same order of keys. */
export const readInjuries = (value: unknown): Injury[] => saved.parse(value ?? []);

/* -- Validation ------------------------------------------------------------------------ */

const LEVELS = [
  ["year", 4],
  ["month", 7],
  ["day", 10],
] as const;

/** Errors of each field. As far as she remembers: a year is only compared with a year. */
export function injuryProblems(
  injury: InjuryValues,
  { today, birthDate }: { today: string; birthDate: string | null },
): Partial<Record<InjuryField, string>> {
  const problems: Partial<Record<InjuryField, string>> = {};
  const { name, date } = toInjury(injury);
  if (!name) problems.name = INJURY_MESSAGES.nameRequired;
  else if (name.length > MAX_NAME) problems.name = INJURY_MESSAGES.nameTooLong;
  if (!injury.month) problems.month = INJURY_MESSAGES.monthRequired;
  if (!injury.year) problems.year = INJURY_MESSAGES.yearRequired;
  if (!injury.month || !injury.year) return problems;

  const isKnown =
    /^\d{4}$/.test(injury.year) &&
    MONTH_OPTIONS.some(({ value }) => value === injury.month) &&
    (!injury.day || dayOptions(injury).includes(injury.day));
  if (!isKnown) return { ...problems, year: INJURY_MESSAGES.dateInvalid };

  for (const [field, length] of LEVELS) {
    if (date.length < length) break;
    const known = date.slice(0, length);
    if (known > today.slice(0, length)) return { ...problems, [field]: INJURY_MESSAGES.future };
    if (birthDate && known < birthDate.slice(0, length)) return { ...problems, [field]: INJURY_MESSAGES.beforeBirth };
  }
  return problems;
}

/* -- How it reads ------------------------------------------------------------------------ */

/** "12 de marzo de 2024", "marzo de 2024" or "2024". */
export function injuryDateText(date: string): string {
  const [year, month, day] = date.split("-");
  if (!month) return year;
  return day ? formatEffectiveDate(date) : `${MONTHS[Number(month) - 1].toLowerCase()} de ${year}`;
}

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;
const DAY_MS = 86_400_000;

/**
 * How long ago it was, never more exact than what she remembers: "hace 12 días", "hace 3 meses",
 * "hace 2 años y 9 meses"; "hace unos 3 meses" without the day, and "hace unos 2 años" with only the year.
 */
export function timeSince(date: string, today: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const [thisYear, thisMonth, thisDay] = today.split("-").map(Number);
  if (!month) {
    const years = thisYear - year;
    if (years < 1) return "este año";
    return years === 1 ? "el año pasado" : `hace unos ${years} años`;
  }
  const months = (thisYear - year) * 12 + thisMonth - month - (day && thisDay < day ? 1 : 0);
  if (months >= 12) {
    const rest = months % 12;
    return `hace ${count(Math.floor(months / 12), "año", "años")}${rest ? ` y ${count(rest, "mes", "meses")}` : ""}`;
  }
  if (!day) {
    if (months < 1) return "este mes";
    return months === 1 ? "el mes pasado" : `hace unos ${months} meses`;
  }
  if (months >= 1) return `hace ${count(months, "mes", "meses")}`;
  const days = Math.round((Date.parse(today) - Date.parse(date)) / DAY_MS);
  if (days < 1) return "hoy";
  return days === 1 ? "ayer" : `hace ${days} días`;
}
