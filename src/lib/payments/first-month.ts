/*
 * First month of an athlete who joins after the due window (P5 / S5; ADR-0037 L59): she
 * pays the classes left in her group's schedule, at the price per class of the package
 * she picks, and her plan applies in full from the next month.
 *
 * SQL is the authority (migration 20261230150100_first_month_charge): choose_plan()
 * creates the charge. This mirror only shows the amount before she chooses and suggests
 * it when the admin corrects the classes; both are tested with the same cases.
 */

import { bogotaMonth, planChoiceTiming, toMonth } from "./month";

export type PackagePrice = { priceCop: number; classesPerMonth: number };

/** Time an athlete spent in one group: its weekly slots as ISO weekdays, one per class. */
export type GroupMembership = {
  weekdays: readonly number[];
  /** YYYY-MM-DD, both included; `toDate` is null while she is in the group. */
  fromDate: string;
  toDate: string | null;
};

export type FirstMonthCharge = { classes: number; amountCop: number };

/** Price of some classes of a package, never more than the package, to the nearest peso. */
export function proratedAmountCop({ priceCop, classesPerMonth }: PackagePrice, classes: number): number {
  return Math.round((priceCop * Math.min(classes, classesPerMonth)) / classesPerMonth);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const utcDay = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`);

/** Classes of a weekly schedule between two dates, both included. */
export function sessionsBetween(weekdays: readonly number[], from: string, to: string): number {
  let sessions = 0;
  for (let day = utcDay(from); day <= utcDay(to); day += DAY_MS) {
    const isoWeekday = new Date(day).getUTCDay() || 7;
    sessions += weekdays.filter((weekday) => weekday === isoWeekday).length;
  }
  return sessions;
}

/** Last day (YYYY-MM-DD) of a month written YYYY-MM-01. */
function lastDayOf(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
}

const later = (a: string, b: string) => (a > b ? a : b);
const earlier = (a: string, b: string) => (a < b ? a : b);

/** Join date, whether she has a group today, and the classes of `month` she can attend. */
export function firstMonthAttendance(
  memberships: readonly GroupMembership[],
  month: string,
): { joinDate: string | null; inGroup: boolean; sessions: number } {
  const monthEnd = lastDayOf(month);
  return {
    joinDate: memberships.length ? memberships.map((item) => item.fromDate).reduce(earlier) : null,
    inGroup: memberships.some((item) => item.toDate === null),
    sessions: memberships.reduce(
      (total, item) =>
        total + sessionsBetween(item.weekdays, later(item.fromDate, month), earlier(item.toDate ?? monthEnd, monthEnd)),
      0,
    ),
  };
}

export type FirstMonthContext = {
  /** Her groups of the package's discipline, modality and level. */
  memberships: readonly GroupMembership[];
  firstPlan: boolean;
  hasChargeThisMonth: boolean;
  /** Setting payment_due_end_day; null/undefined falls back to the default. */
  paymentDueEndDay?: number | null;
};

/** What choosing this package now would charge for the rest of the month, or null. */
export function firstMonthCharge(
  now: Date,
  plan: PackagePrice,
  { memberships, ...choice }: FirstMonthContext,
): FirstMonthCharge | null {
  if (!choice.firstPlan || choice.hasChargeThisMonth) return null;
  const month = bogotaMonth(now);
  const { joinDate, inGroup, sessions } = firstMonthAttendance(memberships, month);
  if (!joinDate || !inGroup || toMonth(joinDate) !== month || sessions === 0) return null;
  if (planChoiceTiming(now, { ...choice, joinDate }).chargeNow) return null;
  return { classes: Math.min(sessions, plan.classesPerMonth), amountCop: proratedAmountCop(plan, sessions) };
}

/** Only first-month charges (automatic or written by the admin) say how many classes they include. */
export function isFirstMonthCharge(charge: { classesIncluded?: number | null }): boolean {
  return (charge.classesIncluded ?? null) !== null;
}

const MONTH = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" });

/** "5 clases de enero". */
export function monthClassesLabel(classes: number, period: string): string {
  return `${classes} ${classes === 1 ? "clase" : "clases"} de ${MONTH.format(new Date(`${period}T00:00:00Z`))}`;
}
