"use server";

import { z } from "zod";

import type { SubmitReceiptInput, SubmitReceiptResult } from "@/components/payments/receipt-upload";
import { loadAthletePayment, submitReceipt } from "@/lib/payments/athlete-data";
import { discardUnlinkedReceipt } from "@/lib/payments/receipt-discard";
import { athleteSession } from "@/lib/plans/session";

/*
 * Receipt submission of the signed-in athlete (S3; ADR-0012, L60). The file is already in
 * receipts/{her id}/…; submit_payment_receipt() checks ownership, status, file type and
 * size, and the optional details. A submission that does not go through removes the
 * uploaded file when no payment references it (no orphaned receipts, ADR-0014). Logs
 * only codes.
 */

const input = z.object({
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])-01$/),
  path: z.string().min(1).max(300),
  paidOn: z.iso.date().nullable(),
  reference: z.string().trim().max(100).nullable(),
});

const path = z.string().min(1).max(300);

function logError(action: string, error: unknown) {
  console.error(`${action}: ${error instanceof Error ? error.name : "unknown error"}`);
}

export async function submitReceiptAction(values: SubmitReceiptInput): Promise<SubmitReceiptResult> {
  let session: Awaited<ReturnType<typeof athleteSession>> = null;
  let result: SubmitReceiptResult = { status: "error" };
  try {
    session = await athleteSession({ redirectAway: false });
    if (!session) return result;
    const parsed = input.safeParse(values);
    if (!parsed.success) {
      result = { status: "invalid" };
      return result;
    }
    const payment = await loadAthletePayment(session.supabase, parsed.data.period);
    if (!payment) return result;
    result = await submitReceipt(session.supabase, {
      paymentId: payment.id,
      path: parsed.data.path,
      paidOn: parsed.data.paidOn,
      reference: parsed.data.reference || null,
    });
    return result;
  } catch (error) {
    logError("submitReceipt", error);
    result = { status: "error" };
    return result;
  } finally {
    const uploaded = path.safeParse(values?.path);
    if (session && result.status !== "submitted" && uploaded.success) {
      await discardUnlinkedReceipt(session.userId, uploaded.data).catch((error) => logError("discardReceipt", error));
    }
  }
}

/** The submission never answered: remove her uploaded file if no payment references it. */
export async function discardReceiptAction(value: string): Promise<void> {
  try {
    const session = await athleteSession({ redirectAway: false });
    const parsed = path.safeParse(value);
    if (!session || !parsed.success) return;
    await discardUnlinkedReceipt(session.userId, parsed.data);
  } catch (error) {
    logError("discardReceipt", error);
  }
}
