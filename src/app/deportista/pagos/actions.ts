"use server";

import { z } from "zod";

import type { SubmitReceiptInput, SubmitReceiptResult } from "@/components/payments/receipt-upload";
import { connectJobs } from "@/lib/jobs/connect";
import { loadAthletePayment, submitReceipt } from "@/lib/payments/athlete-data";
import { discardUnlinkedReceipt } from "@/lib/payments/receipt-discard";
import { lightenReceipt } from "@/lib/payments/receipt-lighten";
import { athleteSession } from "@/lib/plans/session";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Receipt submission of the signed-in athlete (S3; ADR-0012, L60). The file is already in
 * receipts/{her id}/…; a PDF is made lighter there before the payment points to it.
 * submit_payment_receipt() checks ownership, status, file type and size, and the optional
 * details. At the end every file that no payment references is removed: the original when
 * a lighter copy took its place, or both when the submission does not go through (no
 * orphaned receipts, ADR-0014). A submitted one will expire: the job that deletes it needs
 * to know where the app is. Logs only codes.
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

/** The files that no payment uses: the one submitted is the lighter copy, or the original without one. */
function leftovers({ status }: SubmitReceiptResult, original: string | null, lighter: string | null) {
  if (status !== "submitted") return [original, lighter];
  return lighter ? [original] : [];
}

async function discardLeftovers(userId: string, files: Array<string | null>) {
  for (const file of files) {
    if (file) await discardUnlinkedReceipt(userId, file).catch((error) => logError("discardReceipt", error));
  }
}

/** Failing here never stops her payment: the next receipt tries again. */
async function connectRetention() {
  try {
    await connectJobs(createAdminClient());
  } catch (error) {
    logError("connectJobs", error);
  }
}

export async function submitReceiptAction(values: SubmitReceiptInput): Promise<SubmitReceiptResult> {
  let session: Awaited<ReturnType<typeof athleteSession>> = null;
  let result: SubmitReceiptResult = { status: "error" };
  let lighter: string | null = null;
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
    lighter = await lightenReceipt(session.userId, parsed.data.path);
    result = await submitReceipt(session.supabase, {
      paymentId: payment.id,
      path: lighter ?? parsed.data.path,
      paidOn: parsed.data.paidOn,
      reference: parsed.data.reference || null,
    });
    if (result.status === "submitted") await connectRetention();
    return result;
  } catch (error) {
    logError("submitReceipt", error);
    result = { status: "error" };
    return result;
  } finally {
    const original = path.safeParse(values?.path).data ?? null;
    if (session) await discardLeftovers(session.userId, leftovers(result, original, lighter));
  }
}
