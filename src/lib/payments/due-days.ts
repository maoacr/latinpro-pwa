/*
 * Last day to pay, by month (ADR-0012, ADR-0036). The admin changes it for the next month on, so
 * a charge always keeps the day of its own month. Same rule as public.payment_due_day.
 */

/** In any order; the first month of each day, YYYY-MM-01. */
export type DueDays = readonly { fromMonth: string; lastDay: number }[];

/** Only when nothing is stored, as in the database. */
export const DEFAULT_LAST_DAY = 5;

/** Before any month of the academy: the day that counts until the admin changes it. */
const ALWAYS = "0001-01-01";

/** The same day every month. */
export const everyMonth = (lastDay: number): DueDays => [{ fromMonth: ALWAYS, lastDay }];

/** Last day to pay the charge of `month` (any day of it, YYYY-MM-DD). */
export function lastDayToPay(dueDays: DueDays, month: string): number {
  const started = dueDays.filter(({ fromMonth }) => fromMonth <= month);
  if (started.length === 0) return DEFAULT_LAST_DAY;
  return started.reduce((latest, item) => (item.fromMonth > latest.fromMonth ? item : latest)).lastDay;
}
