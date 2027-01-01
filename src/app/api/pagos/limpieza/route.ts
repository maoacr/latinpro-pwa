import { getJobSecret } from "@/lib/env";
import { hasJobSecret } from "@/lib/jobs/authorize";
import { deleteExpiredReceipts } from "@/lib/payments/receipt-retention";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * The database calls this route when a receipt expired (run_receipt_retention, ADR-0014 and
 * ADR-0028), with the shared secret. It takes nothing from the request: which receipts, is in
 * the database. It does not need the keys of the phone notices.
 */

export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const secret = getJobSecret();
  if (!secret) return new Response(null, { status: 503, headers: NO_STORE });
  if (!hasJobSecret(request, secret)) return new Response(null, { status: 401, headers: NO_STORE });
  try {
    return Response.json(await deleteExpiredReceipts(createAdminClient()), { headers: NO_STORE });
  } catch (error) {
    console.error(`receipt retention: ${error instanceof Error ? error.message : "unknown error"}`);
    return new Response(null, { status: 500, headers: NO_STORE });
  }
}
