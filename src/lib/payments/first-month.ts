/*
 * First month of an athlete who joins after the due window (P5 / S5; ADR-0037 L59): she
 * pays the classes left in her group's schedule, at the price per class of the package
 * she picks, and her plan applies in full from the next month. If she chooses it in a
 * later month, the month she joined is still charged (L64).
 *
 * SQL is the authority (migration 20261230160000_first_month_charge_rules): choose_plan()
 * creates the charge. This mirror only shows the amount before she chooses and suggests
 * it when the admin corrects the classes; both are tested with the same cases.
 */

import { FIRST_PLAN_LAST_DAY, bogotaMonth, planChoiceTiming, toMonth } from "./month";

export type PackagePrice = { priceCop: number; classesPerMonth: number };

/** Time an athlete spent in one group: its weekly slots as ISO weekdays, one per class. */
export type GroupMembership = {
  weekdays: readonly number[];
  /** YYYY-MM-DD, both included; `toDate` is null while she is in the group. */
  fromDate: string;
  toDate: string | null;
};

export type FirstMonthCharge = {
  /** Month charged (YYYY-MM-01): the one she joined. */
  period: string;
  classes: number;
  amountCop: number;
  /** First month (YYYY-MM-01) of the full plan. */
  planFrom: string;
};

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
export function lastDayOf(month: string): string {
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
  /** She has a charge of any month. */
  hasAnyCharge: boolean;
  /** Setting payment_due_end_day; null/undefined falls back to the default. */
  paymentDueEndDay?: number | null;
};

/** What choosing this package now would charge for the month she joined, or null. */
export function firstMonthCharge(
  now: Date,
  plan: PackagePrice,
  { memberships, hasAnyCharge, ...choice }: FirstMonthContext,
): FirstMonthCharge | null {
  const month = bogotaMonth(now);
  const { joinDate, inGroup } = firstMonthAttendance(memberships, month);
  if (!choice.firstPlan || !joinDate || !inGroup) return null;

  const period = toMonth(joinDate);
  const timing = planChoiceTiming(now, { ...choice, joinDate });
  const alreadyCharged = period === month ? choice.hasChargeThisMonth || timing.chargeNow : hasAnyCharge;
  if (period > month || alreadyCharged) return null;

  const joinedOnTime = Number(joinDate.slice(8, 10)) <= (choice.paymentDueEndDay ?? FIRST_PLAN_LAST_DAY);
  const sessions = joinedOnTime ? plan.classesPerMonth : firstMonthAttendance(memberships, period).sessions;
  if (sessions === 0) return null;
  return {
    period,
    classes: Math.min(sessions, plan.classesPerMonth),
    amountCop: proratedAmountCop(plan, sessions),
    planFrom: timing.effectiveMonth,
  };
}

const MONTH = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" });

/** "5 clases de enero". */
export function monthClassesLabel(classes: number, period: string): string {
  return `${classes} ${classes === 1 ? "clase" : "clases"} de ${MONTH.format(new Date(`${period}T00:00:00Z`))}`;
}
