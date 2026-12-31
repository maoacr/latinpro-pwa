import { deleteLeftoverFiles } from "@/lib/documents/store";
import { getSenderEnv } from "@/lib/env";
import { hasJobSecret } from "@/lib/jobs/authorize";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * The database calls this route every hour when a document file has no owner left
 * (run_document_cleanup, ADR-0014 and ADR-0028), with the shared secret. It takes nothing from
 * the request: which files, is in the database.
 */

export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const env = getSenderEnv();
  if (!env) return new Response(null, { status: 503, headers: NO_STORE });
  if (!hasJobSecret(request, env.CRON_SECRET)) return new Response(null, { status: 401, headers: NO_STORE });
  try {
    return Response.json(await deleteLeftoverFiles(createAdminClient()), { headers: NO_STORE });
  } catch (error) {
    console.error(`document cleanup: ${error instanceof Error ? error.message : "unknown error"}`);
    return new Response(null, { status: 500, headers: NO_STORE });
  }
}
