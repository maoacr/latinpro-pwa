/*
 * Manual first-month charge (ADR-0037 L58). An athlete joining after day 5 gets a charge
 * created by the admin: classes left in the month and amount written by hand, optional
 * note and group (kind manual_prorated, no package snapshot). Same checks, in the same
 * order, as public.create_manual_first_month_charge (which also checks the admin role,
 * the athlete, the group and one charge per athlete and month).
 */

import { isMonth } from "./month";

export type ChargeKind = "plan" | "manual_prorated";

export type ManualChargeInput = {
  period: string;
  classesIncluded: number;
  amountCop: number;
  note?: string | null;
  groupId?: string | null;
};

export type ManualChargeError = "invalid_period" | "classes_required" | "amount_required";

function isPositiveInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 1;
}

/** First failing rule of a manual first-month charge, or null when it is valid. */
export function validateManualCharge(input: ManualChargeInput): ManualChargeError | null {
  if (!isMonth(input.period)) return "invalid_period";
  if (!isPositiveInteger(input.classesIncluded)) return "classes_required";
  if (!isPositiveInteger(input.amountCop)) return "amount_required";
  return null;
}
