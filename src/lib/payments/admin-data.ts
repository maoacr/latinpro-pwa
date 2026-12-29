import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import type { AdminFilters, RowKind } from "./admin";
import { isOverdue } from "./athlete";
import type { PaymentStatus } from "./status";

/*
 * Admin payments reads (P4a / S4) with the admin's own client: RLS lets an active admin
 * read every payment, charge, payment event and receipt. Writes go through
 * confirm_payment(), reject_payment() and confirm_manual_payment(), which check the
 * admin role themselves. Errors carry only table names and codes.
 */

type Client = SupabaseClient<Database>;

const ATHLETE = "profiles!payments_athlete_id_fkey(first_name, first_surname)";

type AthleteName = { first_name: string; first_surname: string } | null;

const athleteName = (profile: AthleteName) =>
  profile ? `${profile.first_name} ${profile.first_surname}` : "Deportista";

export type AdminPaymentRow = {
  /** Row key (a payment can appear once per rejection). */
  key: string;
  paymentId: string;
  athleteName: string;
  period: string;
  kind: RowKind;
  /** When it was confirmed or rejected. */
  at: string | null;
  reason: string | null;
  manual: boolean;
};

export async function loadAdminPayments(
  client: Client,
  filters: AdminFilters,
  { now, dueEndDay }: { now: Date; dueEndDay: number },
): Promise<AdminPaymentRow[]> {
  if (filters.tab === "rejected" && !filters.overdue) return loadRejections(client, filters.month);

  const status: PaymentStatus = filters.overdue ? "pending" : filters.tab === "confirmed" ? "confirmed" : "to_confirm";
  let query = client
    .from("payments")
    .select(`id, status, manual, submitted_at, confirmed_at, monthly_charges!inner(period, classes_included), ${ATHLETE}`)
    .eq("status", status);
  if (filters.month) query = query.eq("monthly_charges.period", filters.month);
  const { data, error } = await query;
  if (error) throw new Error(`payments: ${error.code}`);

  const rows = data
    .map((row) => {
      const period = row.monthly_charges.period;
      const kind: RowKind = filters.overdue ? "overdue" : (row.status as "to_confirm" | "confirmed");
      return {
        key: row.id,
        paymentId: row.id,
        athleteName: athleteName(row.profiles as AthleteName),
        period,
        kind,
        at: kind === "confirmed" ? row.confirmed_at : kind === "to_confirm" ? row.submitted_at : null,
        reason: null,
        manual: row.manual,
        classesIncluded: row.monthly_charges.classes_included,
      };
    })
    .filter((row) => !filters.overdue || isOverdue({ ...row, status: "pending" }, now, dueEndDay));

  // Oldest receipt first (a queue); newest confirmation first; oldest overdue first.
  return rows.sort((a, b) => {
    if (a.kind === "confirmed") return (b.at ?? "").localeCompare(a.at ?? "");
    if (a.kind === "overdue") return a.period.localeCompare(b.period) || a.athleteName.localeCompare(b.athleteName);
    return (a.at ?? "").localeCompare(b.at ?? "");
  });
}

async function loadRejections(client: Client, month: string | null): Promise<AdminPaymentRow[]> {
  let query = client
    .from("payment_events")
    .select(`id, at, reason, payments!inner(id, manual, monthly_charges!inner(period), ${ATHLETE})`)
    .eq("action", "rejected")
    .order("at", { ascending: false });
  if (month) query = query.eq("payments.monthly_charges.period", month);
  const { data, error } = await query;
  if (error) throw new Error(`payment_events: ${error.code}`);
  return data.map((row) => ({
    key: String(row.id),
    paymentId: row.payments.id,
    athleteName: athleteName(row.payments.profiles as AthleteName),
    period: row.payments.monthly_charges.period,
    kind: "rejected",
    at: row.at,
    reason: row.reason,
    manual: row.payments.manual,
  }));
}

export type AdminPayment = {
  id: string;
  athleteId: string;
  athleteName: string;
  period: string;
  totalCop: number;
  status: PaymentStatus;
  manual: boolean;
  manualNote: string | null;
  rejectionReason: string | null;
  submittedAt: string | null;
  paidOn: string | null;
  transferReference: string | null;
  receiptPath: string | null;
  receiptMimeType: string | null;
  receiptDeleted: boolean;
};

/** One payment for the receipt viewer, or null. */
export async function loadAdminPayment(client: Client, id: string): Promise<AdminPayment | null> {
  const { data, error } = await client
    .from("payments")
    .select(
      `id, athlete_id, status, manual, manual_note, rejection_reason, submitted_at, paid_on, transfer_reference, receipt_path, receipt_mime_type, receipt_deleted_at, monthly_charges!inner(period, total_cop), ${ATHLETE}`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`payments: ${error.code}`);
  if (!data) return null;
  return {
    id: data.id,
    athleteId: data.athlete_id,
    athleteName: athleteName(data.profiles as AthleteName),
    period: data.monthly_charges.period,
    totalCop: data.monthly_charges.total_cop,
    status: data.status,
    manual: data.manual,
    manualNote: data.manual_note,
    rejectionReason: data.rejection_reason,
    submittedAt: data.submitted_at,
    paidOn: data.paid_on,
    transferReference: data.transfer_reference,
    receiptPath: data.receipt_path,
    receiptMimeType: data.receipt_mime_type,
    receiptDeleted: data.receipt_deleted_at !== null,
  };
}

/** "invalid_input": the text failed validation; "invalid": the SQL refused the change (23514). */
export type AdminPaymentResult =
  | { status: "saved" }
  | { status: "invalid" | "invalid_input" | "forbidden" | "not_found" | "error" };

type Rpc = "confirm_payment" | "reject_payment" | "confirm_manual_payment";

/** Runs one admin payment RPC and maps its SQL error codes. */
export async function runPaymentRpc(
  client: Client,
  rpc: Rpc,
  args: { p_payment_id: string; p_reason?: string; p_note?: string },
): Promise<AdminPaymentResult> {
  const { error } =
    rpc === "confirm_payment"
      ? await client.rpc("confirm_payment", { p_payment_id: args.p_payment_id })
      : rpc === "reject_payment"
        ? await client.rpc("reject_payment", { p_payment_id: args.p_payment_id, p_reason: args.p_reason ?? "" })
        : await client.rpc("confirm_manual_payment", { p_payment_id: args.p_payment_id, p_note: args.p_note ?? "" });
  if (!error) return { status: "saved" };
  console.error(`${rpc}: ${error.code}`);
  if (error.code === "23514") return { status: "invalid" };
  if (error.code === "42501") return { status: "forbidden" };
  if (error.code === "P0002") return { status: "not_found" };
  return { status: "error" };
}

export type ProfilePayment = {
  id: string;
  period: string;
  totalCop: number;
  status: PaymentStatus;
  confirmedAt: string | null;
  /** Classes of a first-month charge; null for a monthly plan. */
  classesIncluded: number | null;
};

/** Payments of one athlete, oldest month first (athlete profile Pagos tab). */
export async function loadProfilePayments(client: Client, athleteId: string): Promise<ProfilePayment[]> {
  const { data, error } = await client
    .from("payments")
    .select("id, status, confirmed_at, monthly_charges!inner(period, total_cop, classes_included)")
    .eq("athlete_id", athleteId);
  if (error) throw new Error(`payments: ${error.code}`);
  return data
    .map((row) => ({
      id: row.id,
      period: row.monthly_charges.period,
      totalCop: row.monthly_charges.total_cop,
      status: row.status,
      confirmedAt: row.confirmed_at,
      classesIncluded: row.monthly_charges.classes_included,
    }))
    .sort((a, b) => a.period.localeCompare(b.period));
}
