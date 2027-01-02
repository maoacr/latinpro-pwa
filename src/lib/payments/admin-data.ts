import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import type { AdminFilters, RowKind } from "./admin";
import { isOverdue } from "./athlete";
import type { ChargeAdjustment, ChargeInput } from "./charge-form";
import { loadDueDays } from "./due-days-data";
import type { PackagePrice } from "./first-month";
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

export type AdminPaymentList = {
  rows: AdminPaymentRow[];
  /** There are more than the ones shown. */
  more: boolean;
};

/** The first `shown`; one more was asked for to know whether it goes on. */
const firstOf = <Row,>(rows: Row[], shown: number) => ({ rows: rows.slice(0, shown), more: rows.length > shown });

/**
 * What waits for the admin (to confirm, overdue) is always whole. What is done grows every month, so
 * it comes from the newest and by parts.
 */
export async function loadAdminPayments(client: Client, filters: AdminFilters, now: Date): Promise<AdminPaymentList> {
  if (filters.tab === "rejected" && !filters.overdue) return loadRejections(client, filters);

  const status: PaymentStatus = filters.overdue ? "pending" : filters.tab === "confirmed" ? "confirmed" : "to_confirm";
  let query = client
    .from("payments")
    .select(`id, status, manual, submitted_at, confirmed_at, monthly_charges!inner(period, due_on), ${ATHLETE}`)
    .eq("status", status);
  if (filters.month) query = query.eq("monthly_charges.period", filters.month);
  if (status === "confirmed") query = query.order("confirmed_at", { ascending: false }).limit(filters.shown + 1);
  const [{ data, error }, days] = await Promise.all([query, filters.overdue ? loadDueDays(client) : null]);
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
        dueOn: row.monthly_charges.due_on,
      };
    })
    .filter((row) => !days || isOverdue({ ...row, status: "pending" }, now, days));

  // Oldest receipt first (a queue); newest confirmation first; oldest overdue first.
  rows.sort((a, b) => {
    if (a.kind === "confirmed") return (b.at ?? "").localeCompare(a.at ?? "");
    if (a.kind === "overdue") return a.period.localeCompare(b.period) || a.athleteName.localeCompare(b.athleteName);
    return (a.at ?? "").localeCompare(b.at ?? "");
  });
  return status === "confirmed" ? firstOf(rows, filters.shown) : { rows, more: false };
}

async function loadRejections(client: Client, { month, shown }: AdminFilters): Promise<AdminPaymentList> {
  let query = client
    .from("payment_events")
    .select(`id, at, reason, payments!inner(id, manual, monthly_charges!inner(period), ${ATHLETE})`)
    .eq("action", "rejected")
    .order("at", { ascending: false })
    .limit(shown + 1);
  if (month) query = query.eq("payments.monthly_charges.period", month);
  const { data, error } = await query;
  if (error) throw new Error(`payment_events: ${error.code}`);
  const rows = data.map((row) => ({
    key: String(row.id),
    paymentId: row.payments.id,
    athleteName: athleteName(row.payments.profiles as AthleteName),
    period: row.payments.monthly_charges.period,
    kind: "rejected" as const,
    at: row.at,
    reason: row.reason,
    manual: row.payments.manual,
  }));
  return firstOf(rows, shown);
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
  chargeId: string;
  /** Classes of a first-month charge; null for a monthly plan. */
  classesIncluded: number | null;
  /** Last day to pay a first-month charge (YYYY-MM-DD); null for a monthly plan. */
  dueOn: string | null;
  /** Package frozen on the charge; null when the admin wrote it by hand. */
  plan: (PackagePrice & { name: string }) | null;
  /** Corrections of a first-month charge, oldest first (ADR-0037 L59). */
  adjustments: Array<ChargeAdjustment & { id: number }>;
};

/** One payment for the receipt viewer, or null. */
export async function loadAdminPayment(client: Client, id: string): Promise<AdminPayment | null> {
  const { data, error } = await client
    .from("payments")
    .select(
      `id, athlete_id, status, manual, manual_note, rejection_reason, submitted_at, paid_on, transfer_reference, receipt_path, receipt_mime_type, receipt_deleted_at, monthly_charges!inner(id, period, total_cop, classes_included, due_on, package_name, package_price_cop, package_classes_per_month, charge_adjustments(id, previous_classes, previous_total_cop, new_classes, new_total_cop, reason)), ${ATHLETE}`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`payments: ${error.code}`);
  if (!data) return null;
  const charge = data.monthly_charges;
  return {
    id: data.id,
    chargeId: charge.id,
    classesIncluded: charge.classes_included,
    dueOn: charge.due_on,
    plan:
      charge.package_name !== null && charge.package_price_cop !== null && charge.package_classes_per_month !== null
        ? {
            name: charge.package_name,
            priceCop: charge.package_price_cop,
            classesPerMonth: charge.package_classes_per_month,
          }
        : null,
    adjustments: charge.charge_adjustments
      .toSorted((a, b) => a.id - b.id)
      .map((row) => ({
        id: row.id,
        previousClasses: row.previous_classes,
        previousTotalCop: row.previous_total_cop,
        newClasses: row.new_classes,
        newTotalCop: row.new_total_cop,
        reason: row.reason,
      })),
    athleteId: data.athlete_id,
    athleteName: athleteName(data.profiles as AthleteName),
    period: charge.period,
    totalCop: charge.total_cop,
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
  return rpcResult(rpc, error);
}

function rpcResult(rpc: string, error: { code: string } | null): AdminPaymentResult {
  if (!error) return { status: "saved" };
  console.error(`${rpc}: ${error.code}`);
  // 23505: the athlete already has a charge for that month.
  if (error.code === "23514" || error.code === "23505") return { status: "invalid" };
  if (error.code === "42501") return { status: "forbidden" };
  if (error.code === "P0002") return { status: "not_found" };
  return { status: "error" };
}

/** Corrects a first-month charge that is still pending (ADR-0037 L59). */
export async function adjustFirstMonthCharge(
  client: Client,
  chargeId: string,
  input: ChargeInput,
): Promise<AdminPaymentResult> {
  const { error } = await client.rpc("adjust_first_month_charge", {
    p_charge_id: chargeId,
    p_classes: input.classes,
    p_amount_cop: input.amountCop,
    p_reason: input.reason,
  });
  return rpcResult("adjust_first_month_charge", error);
}

/** Writes the first-month charge the system could not compute (ADR-0037 L58). */
export async function createFirstMonthCharge(
  client: Client,
  athleteId: string,
  period: string,
  input: ChargeInput,
): Promise<AdminPaymentResult> {
  const { error } = await client.rpc("create_manual_first_month_charge", {
    p_athlete_id: athleteId,
    p_period: period,
    p_classes_included: input.classes,
    p_amount_cop: input.amountCop,
    p_note: input.reason,
  });
  return rpcResult("create_manual_first_month_charge", error);
}

/** Whether the athlete already had a plan in the month (then it is not her first one). */
export async function hasPlanInForce(client: Client, athleteId: string, month: string): Promise<boolean> {
  const { count, error } = await client
    .from("plan_selections")
    .select("id", { count: "exact", head: true })
    .eq("athlete_id", athleteId)
    .lte("effective_month", month);
  if (error) throw new Error(`plan_selections: ${error.code}`);
  return (count ?? 0) > 0;
}

export type ProfilePayment = {
  id: string;
  period: string;
  totalCop: number;
  status: PaymentStatus;
  confirmedAt: string | null;
  /** Classes of a first-month charge; null for a monthly plan. */
  classesIncluded: number | null;
  /** Last day to pay a first-month charge (YYYY-MM-DD); null for a monthly plan. */
  dueOn: string | null;
};

/** Payments of one athlete, oldest month first (athlete profile Pagos tab). */
export async function loadProfilePayments(client: Client, athleteId: string): Promise<ProfilePayment[]> {
  const { data, error } = await client
    .from("payments")
    .select("id, status, confirmed_at, monthly_charges!inner(period, total_cop, classes_included, due_on)")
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
      dueOn: row.monthly_charges.due_on,
    }))
    .sort((a, b) => a.period.localeCompare(b.period));
}
