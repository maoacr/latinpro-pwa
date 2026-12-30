"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { callerIsActiveAdmin } from "@/lib/athletes/create-athlete";
import {
  ADMIN_PAYMENTS_PATH,
  ADMIN_TEXT_MAX,
  QUICK_REASONS,
  composeRejectReason,
  manualNoteError,
  rejectReasonError,
} from "@/lib/payments/admin";
import {
  type AdminPaymentResult,
  adjustFirstMonthCharge,
  createFirstMonthCharge,
  runPaymentRpc,
} from "@/lib/payments/admin-data";
import { type ChargeFormValues, parseChargeForm } from "@/lib/payments/charge-form";
import { bogotaMonth } from "@/lib/payments/month";
import { createClient } from "@/lib/supabase/server";

/*
 * Admin payment actions (P4a / S4; ADR-0012, ADR-0037, L61): confirm a receipt, reject it
 * with a mandatory reason, or confirm the payment manually with a mandatory note; adjust
 * a first-month charge or create the one the system could not compute, with a mandatory
 * reason (P5 / S5, ADR-0037 L59). The caller must be an active admin (checked here and again by each SQL function). Logs
 * only codes.
 */

const id = z.uuid();

async function adminClient() {
  const client = await createClient();
  return (await callerIsActiveAdmin(client)) ? client : null;
}

function done(result: AdminPaymentResult): AdminPaymentResult {
  if (result.status === "saved") revalidatePath(ADMIN_PAYMENTS_PATH, "layout");
  return result;
}

async function run(targetId: unknown, call: (client: NonNullable<Awaited<ReturnType<typeof adminClient>>>, id: string) => Promise<AdminPaymentResult>) {
  try {
    const parsed = id.safeParse(targetId);
    if (!parsed.success) return { status: "not_found" } as const;
    const client = await adminClient();
    if (!client) return { status: "forbidden" } as const;
    return done(await call(client, parsed.data));
  } catch (error) {
    console.error(`admin payment action: ${error instanceof Error ? error.name : "unknown error"}`);
    return { status: "error" } as const;
  }
}

export async function confirmPaymentAction(paymentId: string): Promise<AdminPaymentResult> {
  return run(paymentId, (client, payment) => runPaymentRpc(client, "confirm_payment", { p_payment_id: payment }));
}

export async function rejectPaymentAction(
  paymentId: string,
  values: { quick: string | null; text: string },
): Promise<AdminPaymentResult> {
  const quick = QUICK_REASONS.find((reason) => reason === values?.quick) ?? null;
  const text = typeof values?.text === "string" ? values.text : "";
  const reason = composeRejectReason(quick, text);
  if (rejectReasonError(text) || reason.length > ADMIN_TEXT_MAX) return { status: "invalid_input" };
  return run(paymentId, (client, payment) =>
    runPaymentRpc(client, "reject_payment", { p_payment_id: payment, p_reason: reason }),
  );
}

export async function confirmManualPaymentAction(paymentId: string, note: string): Promise<AdminPaymentResult> {
  const text = typeof note === "string" ? note.trim() : "";
  if (manualNoteError(text) || text.length > ADMIN_TEXT_MAX) return { status: "invalid_input" };
  return run(paymentId, (client, payment) =>
    runPaymentRpc(client, "confirm_manual_payment", { p_payment_id: payment, p_note: text }),
  );
}

export async function adjustChargeAction(chargeId: string, values: ChargeFormValues): Promise<AdminPaymentResult> {
  const parsed = parseChargeForm(values);
  if (!parsed.ok) return { status: "invalid_input" };
  return run(chargeId, (client, charge) => adjustFirstMonthCharge(client, charge, parsed.data));
}

/** For the current month (Bogotá): the first month of an athlete is the one she joins in. */
export async function createFirstMonthChargeAction(
  athleteId: string,
  values: ChargeFormValues,
): Promise<AdminPaymentResult> {
  const parsed = parseChargeForm(values);
  if (!parsed.ok) return { status: "invalid_input" };
  return run(athleteId, (client, athlete) => createFirstMonthCharge(client, athlete, bogotaMonth(), parsed.data));
}
