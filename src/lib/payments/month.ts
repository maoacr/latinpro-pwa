/*
 * Month math for plans and charges (P1 / S1). Periods are the first day of a month,
 * "YYYY-MM-01", in America/Bogota (ADR-0011; UTC-5 all year). Mirrors
 * public.bogota_month() and the period checks of the payments migration.
 */

export const PAYMENTS_TIME_ZONE = "America/Bogota";

/** First day of the Bogotá month containing `now`, as YYYY-MM-01. */
export function bogotaMonth(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PAYMENTS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  return `${year}-${month}-01`;
}

/** A real first-of-month date written as YYYY-MM-01. */
export function isMonth(value: string): boolean {
  if (!/^\d{4}-\d{2}-01$/.test(value)) return false;
  const month = Number(value.slice(5, 7));
  return month >= 1 && month <= 12;
}

/** The month (YYYY-MM-01) of a date YYYY-MM-DD. */
export function toMonth(isoDate: string): string {
  return `${isoDate.slice(0, 7)}-01`;
}

/** `month` plus `count` months (negative goes back). */
export function addMonths(month: string, count: number): string {
  const index = Number(month.slice(0, 4)) * 12 + (Number(month.slice(5, 7)) - 1) + count;
  const year = Math.floor(index / 12);
  const monthNumber = (index % 12) + 1;
  return `${String(year).padStart(4, "0")}-${String(monthNumber).padStart(2, "0")}-01`;
}

/** Day of the month (1-31) in Bogotá at `now`. */
export function bogotaDay(now: Date = new Date()): number {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: PAYMENTS_TIME_ZONE, day: "numeric" }).format(now);
  return Number(day);
}

/**
 * Default last day of the month on which a first plan still applies to the current month
 * (ADR-0037 L58). The real cutoff is the admin setting payment_due_end_day (ADR-0036);
 * this is only its fallback when the setting is missing, as in public.choose_plan_at.
 */
export const FIRST_PLAN_LAST_DAY = 5;

export type PlanChoiceTiming = {
  /** First month (YYYY-MM-01) the choice applies to. */
  effectiveMonth: string;
  /** The full charge of the current month is created right away. */
  chargeNow: boolean;
};

/**
 * When an athlete's plan choice applies (same rule as public.choose_plan_at, ADR-0037 L58):
 * her first plan chosen on days 1 to payment_due_end_day (Bogotá; default 5) of a month
 * for which she has no charge applies to that month and is charged right away, and so
 * does one chosen later when she joined her group on those days of this month; any other
 * choice applies from next month (first charge on day 1 of the next month). The classes
 * left of a month she joined later are firstMonthCharge() (ADR-0037 L59).
 */
export function planChoiceTiming(
  now: Date,
  {
    firstPlan,
    hasChargeThisMonth,
    paymentDueEndDay,
    joinDate,
  }: {
    firstPlan: boolean;
    hasChargeThisMonth: boolean;
    /** The setting payment_due_end_day; null/undefined falls back to FIRST_PLAN_LAST_DAY. */
    paymentDueEndDay?: number | null;
    /** First day (YYYY-MM-DD) in her group; null/undefined without a group. */
    joinDate?: string | null;
  },
): PlanChoiceTiming {
  const current = bogotaMonth(now);
  const lastDay = paymentDueEndDay ?? FIRST_PLAN_LAST_DAY;
  const joinedOnTime =
    !!joinDate && toMonth(joinDate) === current && Number(joinDate.slice(8, 10)) <= lastDay;
  if (firstPlan && !hasChargeThisMonth && (bogotaDay(now) <= lastDay || joinedOnTime)) {
    return { effectiveMonth: current, chargeNow: true };
  }
  return { effectiveMonth: addMonths(current, 1), chargeNow: false };
}
