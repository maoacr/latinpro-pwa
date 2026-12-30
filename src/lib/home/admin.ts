import { type AttendanceClass, classState, percent, summarize } from "@/lib/attendance/classes";
import { athleteCount } from "@/lib/groups/blocks";

/*
 * What the admin's "Inicio" shows (brief 6.1), as pure rules: how today's classes go and
 * the texts of the alerts about athletes.
 */

export type TodaySummary = {
  classes: number;
  /** Classes with an athlete still without a mark. */
  pending: number;
  /** Who came, of the athletes already marked (L67); null when nobody is. */
  share: number | null;
};

export function todaySummary(classes: readonly AttendanceClass[]): TodaySummary {
  const { present, marked } = summarize(classes.flatMap(({ athletes }) => athletes));
  return {
    classes: classes.length,
    pending: classes.filter(({ athletes }) => classState(athletes) === "pending").length,
    share: percent(present, marked),
  };
}

/** "82 %", "Sin marcar" or "Sin clases". */
export function todayValue({ classes, share }: TodaySummary): string {
  if (classes === 0) return "Sin clases";
  return share === null ? "Sin marcar" : `${share} %`;
}

/** "3 clases · 1 por registrar", "3 clases"; null on a day without classes. */
export function todayDetail({ classes, pending }: TodaySummary): string | null {
  if (classes === 0) return null;
  const count = classes === 1 ? "1 clase" : `${classes} clases`;
  return pending === 0 ? count : `${count} · ${pending} por registrar`;
}

export type AlertAthlete = {
  id: string;
  name: string;
  /** How her account is marked. */
  isMinor: boolean;
};

export const ALERT_KINDS = ["minorMismatch", "withoutPlan", "withoutTerms"] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];
export type AthleteAlerts = Record<AlertKind, AlertAthlete[]>;

export function alertText(kind: AlertKind, count: number): string {
  switch (kind) {
    case "minorMismatch":
      return `La fecha de nacimiento de ${athleteCount(count)} no coincide con su marca de menor de edad.`;
    case "withoutPlan":
      return `${athleteCount(count)} aún no ${count === 1 ? "tiene" : "tienen"} un plan.`;
    case "withoutTerms":
      return `${athleteCount(count)} no ${count === 1 ? "ha" : "han"} aceptado los términos vigentes.`;
  }
}

/** What the birth date says against the mark of the account. */
export const mismatchText = ({ isMinor }: Pick<AlertAthlete, "isMinor">) =>
  isMinor ? "Ya es mayor de edad y está marcada como menor." : "Es menor de edad y está marcada como adulta.";

/** "6 comprobantes esperan confirmación." */
export const toConfirmText = (count: number) =>
  count === 1 ? "1 comprobante espera confirmación." : `${count} comprobantes esperan confirmación.`;
