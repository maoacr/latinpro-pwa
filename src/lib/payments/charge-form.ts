import { z } from "zod";

import { formatPriceCop } from "@/lib/catalog/packages-schema";

import { ADMIN_TEXT_MAX } from "./admin";

/*
 * First-month charge written by the admin (P5 / S5; ADR-0037 L58, L59): classes, amount
 * in whole pesos and a required reason. The same form adjusts the automatic charge and
 * creates one when the system could not (no group, or no first login in time). Shared by
 * the client form and the server actions; the SQL functions check it again.
 */

export type ChargeFormValues = { classes: string; amount: string; reason: string };
export type ChargeFormErrors = Partial<Record<keyof ChargeFormValues, string>>;
export type ChargeInput = { classes: number; amountCop: number; reason: string };

export const CHARGE_MESSAGES = {
  classes: "Escribe cuántas clases son, de 1 a 99.",
  amount: "Escribe el valor en pesos, sin puntos ni decimales.",
  reasonRequired: "Escribe el motivo.",
  reasonTooLong: `Escribe máximo ${ADMIN_TEXT_MAX} caracteres.`,
} as const;

const positiveInteger = (maxDigits: number, message: string) =>
  z
    .string({ error: message })
    .trim()
    .regex(new RegExp(`^0*[1-9]\\d{0,${maxDigits - 1}}$`), { error: message })
    .transform(Number);

const chargeSchema = z
  .object({
    classes: positiveInteger(2, CHARGE_MESSAGES.classes),
    amount: positiveInteger(9, CHARGE_MESSAGES.amount),
    reason: z
      .string({ error: CHARGE_MESSAGES.reasonRequired })
      .trim()
      .min(1, { error: CHARGE_MESSAGES.reasonRequired })
      .max(ADMIN_TEXT_MAX, { error: CHARGE_MESSAGES.reasonTooLong }),
  })
  .transform(({ classes, amount, reason }): ChargeInput => ({ classes, amountCop: amount, reason }));

export function parseChargeForm(
  values: unknown,
): { ok: true; data: ChargeInput } | { ok: false; errors: ChargeFormErrors } {
  const parsed = chargeSchema.safeParse(values);
  if (parsed.success) return { ok: true, data: parsed.data };
  const errors: ChargeFormErrors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof ChargeFormValues | undefined;
    if (field) errors[field] ??= issue.message;
  }
  return { ok: false, errors };
}

export type ChargeAdjustment = {
  previousClasses: number;
  previousTotalCop: number;
  newClasses: number;
  newTotalCop: number;
  reason: string;
};

const classesFor = (classes: number, totalCop: number) =>
  `${classes} ${classes === 1 ? "clase" : "clases"} por ${formatPriceCop(totalCop)}`;

/** "Ajustado de 5 clases por $112.500 a 4 clases por $90.000. Motivo: Festivo". */
export function adjustmentText(adjustment: ChargeAdjustment): string {
  const before = classesFor(adjustment.previousClasses, adjustment.previousTotalCop);
  const after = classesFor(adjustment.newClasses, adjustment.newTotalCop);
  return `Ajustado de ${before} a ${after}. Motivo: ${adjustment.reason}`;
}
