import { timingSafeEqual } from "node:crypto";

import { getSenderEnv } from "@/lib/env";
import { sendWaitingNotices } from "@/lib/notices/sender";
import { webPushDeliver } from "@/lib/notices/web-push";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * The database calls this route when there are notices waiting (run_notices, ADR-0028 and
 * ADR-0039), with the shared secret. It takes nothing from the request: what to send, and to
 * whom, is in the database.
 */

export const maxDuration = 60;

const NO_STORE = { "Cache-Control": "no-store" };

function isAuthorized(header: string | null, secret: string): boolean {
  const given = Buffer.from(header ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function POST(request: Request) {
  const env = getSenderEnv();
  if (!env) return new Response(null, { status: 503, headers: NO_STORE });
  if (!isAuthorized(request.headers.get("authorization"), env.CRON_SECRET)) {
    return new Response(null, { status: 401, headers: NO_STORE });
  }
  try {
    return Response.json(await sendWaitingNotices(createAdminClient(), webPushDeliver(env)), { headers: NO_STORE });
  } catch (error) {
    console.error(`notices route: ${error instanceof Error ? error.message : "unknown error"}`);
    return new Response(null, { status: 500, headers: NO_STORE });
  }
}
