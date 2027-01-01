import "server-only";

import { getJobSecret } from "@/lib/env";
import { SENDER_PATH } from "@/lib/notices/paths";
import { siteUrl } from "@/lib/site";
import type { createAdminClient } from "@/lib/supabase/admin";

/**
 * Tells the database where the app is and the secret of its jobs (ADR-0028), so nobody has to
 * copy either by hand. Each thing that will need a job calls it: a phone that turns its notices
 * on, and a receipt that one day expires. Without the secret, as in the previews, it does nothing.
 */
export async function connectJobs(admin: ReturnType<typeof createAdminClient>): Promise<void> {
  const secret = getJobSecret();
  if (!secret) return;
  const { error } = await admin.rpc("connect_notice_sender", { p_url: `${siteUrl}${SENDER_PATH}`, p_secret: secret });
  if (error) throw new Error(`connect_notice_sender: ${error.code}`);
}
