import { addDays, bogotaDate, isoWeekday, longDay, TIME_ZONE } from "@/lib/attendance/dates";
import { percent } from "@/lib/attendance/classes";
import type { Group } from "@/lib/groups/groups";
import { type Weekday, classesOn } from "@/lib/groups/week";
import { type PaymentRef, bogotaToday, dueDay, isOverdue } from "@/lib/payments/athlete";

/*
 * What the athlete's "Inicio" shows (brief 4.1, ADR-0012, ADR-0013), as pure rules: her
 * next class, the payments that need her, and the classes she has taken this month.
 */

/* -- Next class ----------------------------------------------------------------------- */

export type NextClass = { date: string; startsAt: string; groupName: string; discipline: string };

const TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The first class of her groups that has not ended, from now to the same day next week. */
export function nextClass(groups: readonly Group[], now: Date): NextClass | null {
  const today = bogotaDate(now);
  const time = TIME.format(now);
  for (let days = 0; days <= 7; days += 1) {
    const date = addDays(today, days);
    const entry = classesOn(groups, isoWeekday(date) as Weekday).find(({ slot }) => days > 0 || slot.endsAt > time);
    if (entry) {
      const { name, discipline } = entry.group;
      return { date, startsAt: entry.slot.startsAt, groupName: name, discipline };
    }
  }
  return null;
}

/** "Hoy · 16:00", "Mañana · 16:00", "Lunes 4 de enero · 16:00". */
export function nextClassLabel({ date, startsAt }: Pick<NextClass, "date" | "startsAt">, now: Date): string {
  const today = bogotaDate(now);
  const day = date === today ? "Hoy" : date === addDays(today, 1) ? "Mañana" : longDay(date);
  return `${day} · ${startsAt}`;
}

/* -- Payments ------------------------------------------------------------------------- */

/** Every payment still open, oldest first; with none, the one of this month. */
export function homePayments<T extends PaymentRef>(payments: readonly T[], month: string): T[] {
  const byPeriod = payments.toSorted((a, b) => a.period.localeCompare(b.period));
  const open = byPeriod.filter(({ status }) => status !== "confirmed");
  return open.length > 0 ? open : byPeriod.filter(({ period }) => period === month);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

const DAY_AND_MONTH = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "long", timeZone: "UTC" });

/** The line under the amount: what happens with this payment, or until when she can pay. */
export function paymentLine(payment: PaymentRef, now: Date, dueEndDay: number): string {
  if (payment.status === "to_confirm") return "Tu comprobante está en revisión.";
  if (payment.status === "confirmed") return "La academia confirmó tu pago.";
  const due = dueDay(payment, dueEndDay);
  const dueLabel = DAY_AND_MONTH.format(new Date(due));
  if (isOverdue(payment, now, dueEndDay)) return `Venció el ${dueLabel}.`;
  const left = daysBetween(bogotaToday(now), due);
  if (left === 0) return "Vence hoy.";
  if (left === 1) return "Vence mañana.";
  return `Vence el ${dueLabel}. Te quedan ${left} días.`;
}

/* -- Classes of the month ------------------------------------------------------------- */

/** `paidClasses`: null when nothing was charged this month. A class nobody has marked is in no count. */
export type ClassUsage = { paidClasses: number | null; takenClasses: number; missedClasses: number };

const classCount = (count: number) => (count === 1 ? "1 clase" : `${count} clases`);
const takenCount = (count: number) => `${classCount(count)} ${count === 1 ? "tomada" : "tomadas"} este mes`;

/** A missed class uses up a paid one (L70), so she reads why fewer are left. */
function leftLabel(left: number, missedClasses: number): string {
  if (left > 0) return `Te ${left === 1 ? "queda" : "quedan"} ${classCount(left)}.`;
  return missedClasses === 0 ? "Ya tomaste todas tus clases de este mes." : "No te quedan clases este mes.";
}

export type UsageView = {
  /** "5 de 8 clases tomadas este mes" */
  label: string;
  /** 0 to 100; null without paid classes to compare with. */
  share: number | null;
  /** "Te quedan 2 clases." */
  left: string | null;
  /** "Faltaste a 1 clase, que también se descuenta." */
  missed: string | null;
};

/** Null when there is nothing to say: no classes paid and none marked. */
export function usageView({ paidClasses, takenClasses, missedClasses }: ClassUsage): UsageView | null {
  if (paidClasses === null) {
    if (takenClasses + missedClasses === 0) return null;
    return {
      label: takenCount(takenClasses),
      share: null,
      left: null,
      missed: missedClasses === 0 ? null : `Faltaste a ${classCount(missedClasses)}.`,
    };
  }
  const missedEffect = missedClasses === 1 ? "se descuenta" : "se descuentan";
  return {
    label: `${takenClasses} de ${takenCount(paidClasses)}`,
    share: Math.min(percent(takenClasses, paidClasses) ?? 0, 100),
    left: leftLabel(Math.max(paidClasses - takenClasses - missedClasses, 0), missedClasses),
    missed: missedClasses === 0 ? null : `Faltaste a ${classCount(missedClasses)}, que también ${missedEffect}.`,
  };
}
