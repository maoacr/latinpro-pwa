import { z } from "zod";

import { type DueDays, lastDayToPay } from "@/lib/payments/due-days";
import { addMonths, bogotaMonth } from "@/lib/payments/month";
import { monthName } from "@/lib/plans/plan-choice";

/*
 * "Reglas de la academia" in "Configuración" (ADR-0036): what the admin can choose and what each
 * change reaches. public.save_academy_rules has the same limits. None of them touches a charge,
 * a booked class or a receipt that already exists.
 */

export type AcademyRules = {
  /** Last day of the month to pay, from next month on. */
  dueDay: number;
  /** Days of a coach to mark a class, its own day included. */
  coachDays: number;
  /** Hours of notice of an athlete to book, move or cancel a personalized class. */
  noticeHours: number;
  /** Personalized classes the academy gives at the same hour (L109). */
  maxPerHour: number;
  /** Months a receipt is kept. */
  retentionMonths: number;
};

/** When a new last day to pay starts, and the one of the month in course. */
export type DueDayChange = { fromMonth: string; currentDay: number };

export type AcademySettings = { rules: AcademyRules; dueDayChange: DueDayChange };

type Option = { value: number; label: string };

const options = (values: readonly number[], label: (value: number) => string): Option[] =>
  values.map((value) => ({ value, label: label(value) }));

const DUE_DAYS = Array.from({ length: 13 }, (_, index) => index + 3);

export const RULE_OPTIONS: Record<keyof AcademyRules, readonly Option[]> = {
  dueDay: options(DUE_DAYS, (day) => `Día ${day}`),
  coachDays: options([1, 2, 3, 5, 7, 10, 14], (days) => (days === 1 ? "El mismo día" : `${days} días`)),
  // The owner's rule: at least a day (ADR-0038).
  noticeHours: options([24, 36, 48, 72], (hours) => `${hours} horas antes`),
  maxPerHour: options([1, 2, 3, 4, 5, 6, 8, 10], (classes) => (classes === 1 ? "1 clase" : `${classes} clases`)),
  retentionMonths: options([6, 12, 18, 24, 36, 48, 60], (months) => `${months} meses`),
};

const oneOf = (rule: keyof AcademyRules) =>
  z.number().refine((value) => RULE_OPTIONS[rule].some((option) => option.value === value));

/** Only the rules the admin changed. */
export const rulesChangeSchema = z
  .strictObject({
    dueDay: oneOf("dueDay"),
    coachDays: oneOf("coachDays"),
    noticeHours: oneOf("noticeHours"),
    maxPerHour: oneOf("maxPerHour"),
    retentionMonths: oneOf("retentionMonths"),
  })
  .partial();

export type RulesChange = z.infer<typeof rulesChangeSchema>;

export const monthSchema = z.string().regex(/^\d{4}-\d{2}-01$/);

/** The day chosen for next month on, and what counts until then. */
export function dueDayRule(dueDays: DueDays, now: Date): { dueDay: number; change: DueDayChange } {
  const month = bogotaMonth(now);
  const fromMonth = addMonths(month, 1);
  return {
    dueDay: lastDayToPay(dueDays, fromMonth),
    change: { fromMonth, currentDay: lastDayToPay(dueDays, month) },
  };
}

/* -- Words ---------------------------------------------------------------------------- */

const JOINING = "Quien entra hasta ese día paga el mes completo.";

/** Under "Último día para pagar", for the day that is chosen. */
export function dueDayHint(dueDay: number, { fromMonth, currentDay }: DueDayChange): string {
  const month = monthName(fromMonth);
  return dueDay === currentDay
    ? `Si lo cambias, empieza el 1 de ${month}. ${JOINING}`
    : `Empieza el 1 de ${month}; ${monthName(addMonths(fromMonth, -1))} sigue con el día ${currentDay}. ${JOINING}`;
}

export const RULE_HINTS: Record<Exclude<keyof AcademyRules, "dueDay">, string> = {
  coachDays: "Días que tiene el entrenador, con el de la clase. Empieza al guardar; después solo marca un administrador.",
  noticeHours: "Mínimo para que la deportista agende, mueva o cancele. Empieza al guardar; las clases ya agendadas no pierden el plazo que tenían.",
  maxPerHour: "Cuántas puede haber a la misma hora entre todas las deportistas. Empieza al guardar; las ya agendadas se quedan.",
  retentionMonths: "Para los que se suban desde ahora. Al cumplirse se borra el archivo; el pago queda.",
};

/** When the reminders of a pending payment start: the day after the last one to pay. */
export function reminderStart(dueDay: number, { fromMonth, currentDay }: DueDayChange): string {
  return dueDay === currentDay
    ? `el día ${currentDay + 1} de cada mes`
    : `el día ${currentDay + 1} (desde ${monthName(fromMonth)}, el día ${dueDay + 1})`;
}
