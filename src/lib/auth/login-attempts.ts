import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { LoginAttempt } from "@/lib/auth/lockout";
import { type LockoutConfig, lockoutConfig } from "@/lib/auth/lockout-config";
import type { Database } from "@/lib/supabase/database.types";

/*
 * `login_attempts` repository (ADR-0007). Service role only: the table has RLS on
 * and no grants for anon/authenticated. Never receives or stores the password.
 */

type ServiceClient = SupabaseClient<Database>;

/**
 * Rows to read per query: enough to decide the lockout with the active config. The
 * username query needs `usernameMaxAttempts` failures after its last success and the
 * IP query `ipMaxAttempts` failures, so the larger limit covers both.
 */
function recentLimit(config: LockoutConfig): number {
  return Math.max(config.usernameMaxAttempts, config.ipMaxAttempts);
}

export type RecentAttempts = {
  usernameAttempts: LoginAttempt[];
  ipAttempts: LoginAttempt[];
};

/**
 * Attempts after `since` for the username (failures and successes) and the IP (failures).
 * Without the failures cleared when her document was corrected (L86).
 */
export async function fetchRecentAttempts(
  client: ServiceClient,
  { username, ip, since }: { username: string; ip: string | null; since: Date },
  config: LockoutConfig = lockoutConfig,
): Promise<RecentAttempts> {
  const sinceIso = since.toISOString();
  const limit = recentLimit(config);

  const byUsername = client
    .from("login_attempts")
    .select("at, success")
    .eq("username", username)
    .is("cleared_at", null)
    .gt("at", sinceIso)
    .order("at", { ascending: false })
    .limit(limit);

  const byIp = ip
    ? client
        .from("login_attempts")
        .select("at, success")
        .eq("ip", ip)
        .eq("success", false)
        .is("cleared_at", null)
        .gt("at", sinceIso)
        .order("at", { ascending: false })
        .limit(limit)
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
