import "server-only";

import type { createAdminClient } from "@/lib/supabase/admin";

/*
 * Deletes the receipts that expired (ADR-0014, ADR-0028). Which ones is decided only by the
 * database (expired_receipts). The file goes first and its record after: the database marks it
 * only when the file is gone, so a run that stops halfway is finished by the next one, and
 * running it twice changes nothing. Errors carry only names and codes, never a path.
 */

const RECEIPTS_BUCKET = "receipts";

export async function deleteExpiredReceipts(admin: ReturnType<typeof createAdminClient>): Promise<{ receipts: number }> {
  const expired = await admin.rpc("expired_receipts");
  if (expired.error) throw new Error(`expired_receipts: ${expired.error.code}`);
  const paths = expired.data.map(({ path }) => path);
  if (paths.length === 0) return { receipts: 0 };

  const removed = await admin.storage.from(RECEIPTS_BUCKET).remove(paths);
  if (removed.error) throw new Error(`remove from ${RECEIPTS_BUCKET}: ${removed.error.name}`);

  const settled = await admin.rpc("settle_deleted_receipts", { p_paths: paths });
  if (settled.error) throw new Error(`settle_deleted_receipts: ${settled.error.code}`);
  return { receipts: settled.data };
}
