import { planInForce } from "@/lib/payments/plan";
import type { PersonalizedTier } from "@/lib/payments/pricing";
import type { TrainingLabelSource } from "@/lib/training/scope";

import { type PlanChoice, monthTotalCop } from "./plan-choice";

/*
 * The plan of an athlete in a month, worked out from her selections, her charge and the
 * current prices (ADR-0013). Pure rules shared by "Mi plan", the athlete's Inicio and
 * the admin's athlete profile, so all of them show the same plan.
 */

/** A plan as "Mi plan" and the athlete profile show it. */
export type PlanView = PlanChoice & {
  effectiveMonth: string;
  /** Package name; null when the reader cannot see it (deactivated, for the athlete). */
  name: string | null;
  /** Whether the package is still offered. A deactivated one stays in force until she changes it (ADR-0013). */
  active: boolean;
  /** What the package is for; null without the package. */
  training: TrainingLabelSource | null;
  /** Price of the month with the current prices; null without the package. */
  totalCop: number | null;
};

export type PlanSummary = {
  month: string;
  /** Plan in force this month. */
  current: PlanView | null;
  /** Total of this month: her charge when it exists (frozen prices), else the plan's. */
  monthTotalCop: number | null;
  /** Total from the next charge on, when the prices changed after the one of this month; else null. */
  nextTotalCop: number | null;
  /** Whether this month already has a charge, so monthTotalCop is what she owes. */
  charged: boolean;
  /** Classes of her first-month charge this month; null without one (ADR-0037 L59). */
  monthClasses: number | null;
  /** Selection that applies after this month (a change, or a first plan chosen late). */
  scheduled: PlanView | null;
};

/** One selection with its package; the package is null when the reader cannot see it. */
export type PlanSelection = PlanChoice & {
  effectiveMonth: string;
  package: { name: string; active: boolean; priceCop: number; training: TrainingLabelSource } | null;
};

/** Her charge of the month asked. */
export type MonthCharge = { totalCop: number; packageName: string | null; classesIncluded: number | null };

export type PlanPrices = { unitPriceCop: number; tiers: readonly PersonalizedTier[] };

function toView(selection: PlanSelection, prices: PlanPrices): PlanView {
  const { package: pkg, packageId, personalizedQty, effectiveMonth } = selection;
  return {
    packageId,
    personalizedQty,
    effectiveMonth,
    name: pkg?.name ?? null,
    active: pkg?.active ?? false,
    training: pkg?.training ?? null,
    totalCop: monthTotalCop({
      packagePriceCop: pkg?.priceCop ?? null,
      personalized: personalizedQty > 0,
      quantity: personalizedQty,
      ...prices,
    }),
  };
}

/** The next selection after `month`, whatever the order of the rows. */
function nextSelection(selections: readonly PlanSelection[], month: string): PlanSelection | null {
  return selections
    .filter(({ effectiveMonth }) => effectiveMonth > month)
    .reduce<PlanSelection | null>(
      (next, selection) => (next && next.effectiveMonth <= selection.effectiveMonth ? next : selection),
      null,
    );
}

export function summarizePlan({
  month,
  selections,
  charge,
  prices,
}: {
  /** YYYY-MM-01. */
  month: string;
  selections: readonly PlanSelection[];
  charge: MonthCharge | null;
  prices: PlanPrices;
}): PlanSummary {
  const inForce = planInForce(selections, month);
  const next = nextSelection(selections, month);
  const current = inForce && toView(inForce, prices);
  const isNextTotal = charge !== null && charge.classesIncluded === null && !next;
  if (current && current.name === null) current.name = charge?.packageName ?? null;
  return {
    month,
    current,
    monthTotalCop: charge?.totalCop ?? current?.totalCop ?? null,
    nextTotalCop: isNextTotal && current?.totalCop !== charge.totalCop ? (current?.totalCop ?? null) : null,
    charged: charge !== null,
    monthClasses: charge?.classesIncluded ?? null,
    scheduled: next && toView(next, prices),
  };
}
