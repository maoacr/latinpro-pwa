import { z } from "zod";

import { formatPriceCop } from "@/lib/catalog/packages-schema";
import type { FirstMonthCharge } from "@/lib/payments/first-month";
import { addMonths } from "@/lib/payments/month";
import { type PersonalizedTier, computeCharge } from "@/lib/payments/pricing";
import type { TrainingLabelSource } from "@/lib/training/scope";

/*
 * Athlete plan choice (S2; ADR-0009, ADR-0013, ADR-0036, ADR-0037 L57/L58), shared by
 * the first-login "Elige tu plan" step and "Mi plan". Pure rules: the month total, the
 * server-side parsing of a choice, the step a change from "Mi plan" takes and the
 * labels of the designs. When the choice applies (current or next month) is decided
 * by public.choose_plan(); its mirror is planChoiceTiming in @/lib/payments/month.
 */

/** A package the athlete may choose: RLS returns only active ones of her enrollments. */
export type PlanOption = TrainingLabelSource & {
  id: string;
  name: string;
  priceCop: number;
  /** Charged now for the month she joined (ADR-0037 L59, L64), besides the plan. */
  firstMonth?: FirstMonthCharge | null;
};

export type PlanChoiceValues = { packageId: string; personalized: boolean; quantity: number };

export type PlanChoice = { packageId: string; personalizedQty: number };

/** Result of saving a choice: "unavailable" = the package is not hers or not active. */
export type PlanResult =
  | { status: "saved" }
  | { status: "invalid" }
  | { status: "unavailable" }
  | { status: "error" };

/** Stepper bounds of "Clases al mes" (the database only requires 0 or more). */
export const PERSONALIZED_MIN = 1;
export const PERSONALIZED_MAX = 99;

/** Month total: package price + personalized price (tier of exactly that quantity, else unit x qty). */
export function monthTotalCop({
  packagePriceCop,
  personalized,
  quantity,
  unitPriceCop,
  tiers,
}: {
  packagePriceCop: number | null;
  personalized: boolean;
  quantity: number;
  unitPriceCop: number;
  tiers: readonly PersonalizedTier[];
}): number | null {
  if (packagePriceCop === null) return null;
  return computeCharge({
    packagePriceCop,
    personalizedQty: personalized ? quantity : 0,
    unitPriceCop,
    tiers,
  }).totalCop;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const choiceSchema = z.object({
  packageId: z.string(),
  personalized: z.boolean(),
  quantity: z.number().int().min(PERSONALIZED_MIN).max(PERSONALIZED_MAX),
});

export type ParsedChoice =
  | { success: true; data: PlanChoice }
  | { success: false; error: "package_required" | "invalid" };

/** Server-side check of a choice sent by the form. */
export function parsePlanChoice(values: unknown): ParsedChoice {
  const parsed = choiceSchema.safeParse(values);
  if (!parsed.success) return { success: false, error: "invalid" };
  const { packageId, personalized, quantity } = parsed.data;
  if (packageId === "") return { success: false, error: "package_required" };
  if (!UUID.test(packageId)) return { success: false, error: "invalid" };
  return { success: true, data: { packageId, personalizedQty: personalized ? quantity : 0 } };
}

const samePlan = (a: PlanChoice, b: PlanChoice) =>
  a.packageId === b.packageId && a.personalizedQty === b.personalizedQty;

/**
 * What a choice made from "Mi plan" does: picking the plan in force again cancels the
 * scheduled change (or changes nothing when none is scheduled); any other plan is
 * scheduled for next month by choose_plan().
 */
export function planChangeStep({
  current,
  scheduled,
  choice,
}: {
  current: PlanChoice | null;
  scheduled: PlanChoice | null;
  choice: PlanChoice;
}): "choose" | "cancel" | "none" {
  if (!current || !samePlan(current, choice)) return "choose";
  return scheduled ? "cancel" : "none";
}

/** "$245.000 COP" (the designs write "$ — COP"). */
export function formatCop(value: number): string {
  return `${formatPriceCop(value)} COP`;
}

/** Placeholder of the designs while there is no amount. */
export const NO_AMOUNT = "$ — COP";

const MONTH_NAME = new Intl.DateTimeFormat("es-CO", { month: "long", timeZone: "UTC" });

/** "febrero" for 2027-02-01. */
export function monthName(month: string): string {
  return MONTH_NAME.format(new Date(`${month.slice(0, 7)}-01T00:00:00Z`));
}

/** Badge of "Mi plan · cambio programado": "Aplica desde el 1 de febrero". */
export function appliesFromLabel(month: string): string {
  return `Aplica desde el 1 de ${monthName(month)}`;
}

/** After a price changed, what she pays from the next charge on: "Desde el 1 de febrero: $245.000 COP". */
export function nextTotalLabel(month: string, totalCop: number): string {
  return `Desde el 1 de ${monthName(addMonths(month, 1))}: ${formatCop(totalCop)}`;
}

/** "2 clases personalizadas" (singular for one). */
export function personalizedLabel(quantity: number): string {
  return quantity === 1 ? "1 clase personalizada" : `${quantity} clases personalizadas`;
}
