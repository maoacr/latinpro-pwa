/*
 * Plan in force (ADR-0013): the latest selection whose effective month is on or before
 * the month asked; a selection carries over until changed. Same rule as
 * public.plan_in_force().
 */

import { toMonth } from "./month";

/** Latest selection effective on or before the month of `date` (any day of it). */
export function planInForce<T extends { effectiveMonth: string }>(
  selections: readonly T[],
  date: string,
): T | null {
  const month = toMonth(date);
  let best: T | null = null;
  for (const selection of selections) {
    if (selection.effectiveMonth > month) continue;
    if (!best || selection.effectiveMonth > best.effectiveMonth) best = selection;
  }
  return best;
}
