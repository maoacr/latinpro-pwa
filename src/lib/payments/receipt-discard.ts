import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

import { isOwnReceiptPath } from "./athlete";

/*
 * Removes a receipt the athlete uploaded but no payment references (the submission failed
 * or never answered), so failed attempts leave no orphaned financial documents outside
 * the payment-driven retention (ADR-0014). Athletes cannot delete from the receipts
 * bucket themselves; this runs with the service role, only for an object directly in her
 * own folder and only when no payment and no payment event ever pointed to it. Only the
 * submission's own server action calls it, after the RPC answered (no race with an
 * in-flight submission). Logs only codes.
 */
export async function discardUnlinkedReceipt(userId: string, path: string): Promise<void> {
  if (!isOwnReceiptPath(userId, path)) return;
  const admin = createAdminClient();
  // A submitted receipt stays in payment_events even after a rejection and a new
  // submission replace payments.receipt_path: it is audited evidence, never discarded.
  for (const table of ["payments", "payment_events"] as const) {
    const { count, error } = await admin
      .from(table)
      .select("id", { count: "exact", head: true })
      .eq("receipt_path", path);
    if (error) {
      console.error(`discard receipt: ${table} ${error.code}`);
      return;
    }
    if (count !== 0) return;
  }
  const removed = await admin.storage.from("receipts").remove([path]);
  if (removed.error) console.error(`discard receipt: storage ${removed.error.name}`);
}
