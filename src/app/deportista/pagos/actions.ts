"use server";

import { z } from "zod";

import type { SubmitReceiptInput, SubmitReceiptResult } from "@/components/payments/receipt-upload";
import { loadAthletePayment, submitReceipt } from "@/lib/payments/athlete-data";
import { athleteSession } from "@/lib/plans/session";

/*
 * Receipt submission of the signed-in athlete (S3; ADR-0012, L60). The file is already in
 * receipts/{her id}/…; submit_payment_receipt() checks ownership, status, file type and
 * size, and the optional details. Logs only codes.
 */

const input = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/),
  path: z.string().min(1).max(300),
  paidOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  reference: z.string().trim().max(100).nullable(),
});

export async function submitReceiptAction(values: SubmitReceiptInput): Promise<SubmitReceiptResult> {
  try {
    const session = await athleteSession({ redirectAway: false });
    if (!session) return { status: "error" };
    const parsed = input.safeParse(values);
    if (!parsed.success) return { status: "invalid" };
    const payment = await loadAthletePayment(session.supabase, parsed.data.period);
    if (!payment) return { status: "error" };
    return await submitReceipt(session.supabase, {
      paymentId: payment.id,
      path: parsed.data.path,
      paidOn: parsed.data.paidOn,
      reference: parsed.data.reference || null,
    });
  } catch (error) {
    console.error(`submitReceipt: ${error instanceof Error ? error.message : "unknown error"}`);
    return { status: "error" };
  }
}
