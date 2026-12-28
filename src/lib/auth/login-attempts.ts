import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { LoginAttempt } from "@/lib/auth/lockout";
import type { Database } from "@/lib/supabase/database.types";

/*
 * `login_attempts` repository (ADR-0007). Service role only: the table has RLS on
 * and no grants for anon/authenticated. Never receives or stores the password.
 */

type ServiceClient = SupabaseClient<Database>;

/** Enough rows to decide any lockout: both limits (5 and 30) are below it. */
const RECENT_LIMIT = 50;

export type RecentAttempts = {
  usernameAttempts: LoginAttempt[];
  ipAttempts: LoginAttempt[];
};

/** Attempts after `since` for the username (failures and successes) and the IP (failures). */
export async function fetchRecentAttempts(
  client: ServiceClient,
  { username, ip, since }: { username: string; ip: string | null; since: Date },
): Promise<RecentAttempts> {
  const sinceIso = since.toISOString();

  const byUsername = client
    .from("login_attempts")
    .select("at, success")
    .eq("username", username)
    .gt("at", sinceIso)
    .order("at", { ascending: false })
    .limit(RECENT_LIMIT);

  const byIp = ip
    ? client
        .from("login_attempts")
        .select("at, success")
        .eq("ip", ip)
        .eq("success", false)
        .gt("at", sinceIso)
        .order("at", { ascending: false })
        .limit(RECENT_LIMIT)
    : null;

  const [usernameResult, ipResult] = await Promise.all([byUsername, byIp]);
  if (usernameResult.error) {
    throw new Error(`login_attempts (username): ${usernameResult.error.message}`);
  }
  if (ipResult?.error) throw new Error(`login_attempts (ip): ${ipResult.error.message}`);

  return {
    usernameAttempts: usernameResult.data,
    ipAttempts: ipResult?.data ?? [],
  };
}

/** Records one attempt: normalized username, client IP and outcome. */
export async function recordAttempt(
  client: ServiceClient,
  attempt: { username: string; ip: string | null; success: boolean },
): Promise<void> {
  const { error } = await client.from("login_attempts").insert(attempt);
  if (error) throw new Error(`login_attempts insert: ${error.message}`);
}
