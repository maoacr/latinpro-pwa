import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { RECEIPT_MAX_BYTES_DEFAULT, receiptUploadLimit } from "./files";
import { FIRST_PLAN_LAST_DAY } from "./month";
import type { PaymentEvent } from "./athlete";
import type { PaymentStatus } from "./status";

/*
 * Payments reads of the signed-in athlete (P3 / S3) with her own client. RLS does the
 * scoping: payments, charges and payment events = her own rows; active Bre-B keys;
 * public settings; receipts = her own folder (signed URLs). Errors carry only table
 * names and codes. The receipt is submitted through submit_payment_receipt().
 */

type Client = SupabaseClient<Database>;

export type AthletePayment = {
  id: string;
  /** Charge month, YYYY-MM-01. */
  period: string;
  totalCop: number;
  /** Classes of a first-month charge; null for a monthly plan. */
  classesIncluded: number | null;
  /** Last day to pay a first-month charge (YYYY-MM-DD); null for a monthly plan. */
  dueOn: string | null;
  status: PaymentStatus;
  rejectionReason: string | null;
  submittedAt: string | null;
  confirmedAt: string | null;
  createdAt: string;
  receiptPath: string | null;
  receiptMimeType: string | null;
  receiptDeleted: boolean;
};

/** Her payments, oldest month first (as the "Pagos" list of the design). */
export async function loadAthletePayments(client: Client): Promise<AthletePayment[]> {
  const { data, error } = await client
    .from("payments")
    .select(
      "id, status, rejection_reason, submitted_at, confirmed_at, created_at, receipt_path, receipt_mime_type, receipt_deleted_at, monthly_charges!inner(period, total_cop, classes_included, due_on)",
    );
  if (error) throw new Error(`payments: ${error.code}`);
  return data
    .map((row) => ({
      id: row.id,
      period: row.monthly_charges.period,
      totalCop: row.monthly_charges.total_cop,
      classesIncluded: row.monthly_charges.classes_included,
      dueOn: row.monthly_charges.due_on,
      status: row.status,
      rejectionReason: row.rejection_reason,
      submittedAt: row.submitted_at,
      confirmedAt: row.confirmed_at,
      createdAt: row.created_at,
      receiptPath: row.receipt_path,
      receiptMimeType: row.receipt_mime_type,
      receiptDeleted: row.receipt_deleted_at !== null,
    }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

/** Her payment of a month (YYYY-MM-01), or null. */
export async function loadAthletePayment(client: Client, period: string): Promise<AthletePayment | null> {
  return (await loadAthletePayments(client)).find((payment) => payment.period === period) ?? null;
}

/** Status events of her payments, oldest first. */
export async function loadPaymentEvents(
  client: Client,
  payments: readonly Pick<AthletePayment, "id" | "period">[],
): Promise<PaymentEvent[]> {
  if (payments.length === 0) return [];
  const periods = new Map(payments.map((payment) => [payment.id, payment.period]));
  const { data, error } = await client
    .from("payment_events")
    .select("payment_id, action, at, reason")
    .in("payment_id", [...periods.keys()])
    .order("at", { ascending: true });
  if (error) throw new Error(`payment_events: ${error.code}`);
  return data.map((row) => ({
    paymentId: row.payment_id,
    period: periods.get(row.payment_id) ?? "",
    action: row.action,
    at: row.at,
    reason: row.reason,
  }));
}

export type PaymentSettings = { dueEndDay: number; receiptMaxBytes: number };

/** payment_due_end_day (default 5) and the receipt upload limit (default 5 MB). */
export async function loadPaymentSettings(client: Client): Promise<PaymentSettings> {
  const { data, error } = await client
    .from("settings")
    .select("key, value")
    .in("key", ["payment_due_end_day", "receipt_max_bytes"]);
  if (error) throw new Error(`settings: ${error.code}`);
  const value = (key: string) => Number(data.find((row) => row.key === key)?.value);
  const dueEndDay = value("payment_due_end_day");
  const maxBytes = value("receipt_max_bytes");
  return {
    dueEndDay: Number.isInteger(dueEndDay) && dueEndDay >= 1 ? dueEndDay : FIRST_PLAN_LAST_DAY,
    receiptMaxBytes: receiptUploadLimit(
      Number.isInteger(maxBytes) && maxBytes >= 1 ? maxBytes : RECEIPT_MAX_BYTES_DEFAULT,
    ),
  };
}

export type BrebKey = { id: string; label: string | null; key: string; accountHolder: string | null };

/** Active Bre-B keys (ADR-0034), oldest first. */
export async function loadBrebKeys(client: Client): Promise<BrebKey[]> {
  const { data, error } = await client
    .from("breb_keys")
    .select("id, label, key, account_holder")
    .eq("active", true)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`breb_keys: ${error.code}`);
  return data.map((row) => ({ id: row.id, label: row.label, key: row.key, accountHolder: row.account_holder }));
}

/** Lifetime of a receipt preview link (ADR-0014: short-lived signed URLs). */
export const RECEIPT_URL_SECONDS = 120;

/** Short-lived link to her receipt, or null when it is gone. */
export async function receiptUrl(client: Client, path: string): Promise<string | null> {
  const { data, error } = await client.storage.from("receipts").createSignedUrl(path, RECEIPT_URL_SECONDS);
  if (error) {
    console.error(`receipts signed url: ${error.name}`);
    return null;
  }
  return data.signedUrl;
}

export type SubmitReceiptResult = { status: "submitted" } | { status: "invalid" } | { status: "error" };

/** submit_payment_receipt with the optional details (L60). */
export async function submitReceipt(
  client: Client,
  input: { paymentId: string; path: string; paidOn: string | null; reference: string | null },
): Promise<SubmitReceiptResult> {
  const { error } = await client.rpc("submit_payment_receipt", {
    p_payment_id: input.paymentId,
    p_receipt_path: input.path,
    p_paid_on: input.paidOn,
    p_transfer_reference: input.reference,
  });
  if (!error) return { status: "submitted" };
  console.error(`submit_payment_receipt: ${error.code}`);
  return error.code === "23514" ? { status: "invalid" } : { status: "error" };
}
