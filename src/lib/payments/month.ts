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

/** Last day of the month on which a first plan still applies to the current month (ADR-0037 L58). */
export const FIRST_PLAN_LAST_DAY = 5;

export type PlanChoiceTiming = {
  /** First month (YYYY-MM-01) the choice applies to. */
  effectiveMonth: string;
  /** The charge of the current month is created right away (first plan on days 1-5). */
  chargeNow: boolean;
};

/**
 * When an athlete's plan choice applies (same rule as public.choose_plan_at, ADR-0037 L58):
 * her first plan chosen on days 1-5 (Bogotá) of a month for which she has no charge
 * applies to that month and is charged right away; any other choice applies from next
 * month (first charge on day 1 of the next month).
 */
export function planChoiceTiming(
  now: Date,
  { firstPlan, hasChargeThisMonth }: { firstPlan: boolean; hasChargeThisMonth: boolean },
): PlanChoiceTiming {
  const current = bogotaMonth(now);
  if (firstPlan && !hasChargeThisMonth && bogotaDay(now) <= FIRST_PLAN_LAST_DAY) {
    return { effectiveMonth: current, chargeNow: true };
  }
  return { effectiveMonth: addMonths(current, 1), chargeNow: false };
}
