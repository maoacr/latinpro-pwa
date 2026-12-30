/*
 * Personalized-class credits (ADR-0013, ADR-0037). Same computation as
 * public.personalized_credit_balance(): purchased credits are usable only in their
 * month; credits returned by an admin cancellation in month M are usable in M and M+1. A
 * class the athlete cancels or moves to another month is released: it stops being scheduled,
 * and its credit keeps its own month (ADR-0038).
 * Credits are consumed earliest-expiry first; absence_lost and expired entries do not
 * change availability. Bought credits exist only once the payment is confirmed
 * (ADR-0037 L57; public.payment_grant_purchased_credits).
 */

import { addMonths } from "./month";
import type { PaymentStatus } from "./status";

export type CreditKind = "purchased" | "scheduled" | "released" | "returned" | "absence_lost" | "expired";

export type CreditEntry = { period: string; kind: CreditKind; quantity: number };

export type CreditBalance = {
  period: string;
  purchased: number;
  scheduled: number;
  returned: number;
  absenceLost: number;
  carriedIn: number;
  available: number;
};

/**
 * Purchased entry a charge adds to the ledger: its personalized quantity for the charge
 * month, only when its payment is confirmed (normal or manual); null otherwise.
 */
export function boughtCredits(
  charge: { period: string; personalizedQty: number },
  status: PaymentStatus,
): CreditEntry | null {
  if (status !== "confirmed" || charge.personalizedQty <= 0) return null;
  return { period: charge.period, kind: "purchased", quantity: charge.personalizedQty };
}

type Totals = { purchased: number; scheduled: number; returned: number; absenceLost: number };

function totalsFor(entries: readonly CreditEntry[], period: string): Totals {
  const totals: Totals = { purchased: 0, scheduled: 0, returned: 0, absenceLost: 0 };
  for (const entry of entries) {
    if (entry.period !== period) continue;
    if (entry.kind === "purchased") totals.purchased += entry.quantity;
    else if (entry.kind === "scheduled") totals.scheduled += entry.quantity;
    else if (entry.kind === "released") totals.scheduled -= entry.quantity;
    else if (entry.kind === "returned") totals.returned += entry.quantity;
    else if (entry.kind === "absence_lost") totals.absenceLost += entry.quantity;
  }
  return totals;
}

/** Credit balance of `month` (YYYY-MM-01). */
export function creditBalance(entries: readonly CreditEntry[], month: string): CreditBalance {
  const periods = entries.map((entry) => entry.period).filter((period) => period <= month);
  const empty: CreditBalance = {
    period: month,
    purchased: 0,
    scheduled: 0,
    returned: 0,
    absenceLost: 0,
    carriedIn: 0,
    available: 0,
  };
  if (periods.length === 0) return empty;

  let period = periods.reduce((first, candidate) => (candidate < first ? candidate : first));
  let carriedIn = 0;
  for (;;) {
    const totals = totalsFor(entries, period);
    const expiring = carriedIn + totals.purchased;
    const returnedLeft =
      totals.returned - Math.min(totals.returned, Math.max(totals.scheduled - expiring, 0));
    if (period === month) {
      return {
        period,
        ...totals,
        carriedIn,
        available: Math.max(expiring - totals.scheduled, 0) + returnedLeft,
      };
    }
    carriedIn = returnedLeft;
    period = addMonths(period, 1);
  }
}
