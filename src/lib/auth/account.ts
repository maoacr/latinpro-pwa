import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

export type AccountState = Pick<
  Database["public"]["Tables"]["profiles"]["Row"],
  "role" | "status"
>;

/**
 * Role and status of an account, read with the signed-in user's client (RLS: a user
 * reads her own row, ADR-0035). Null when the profile row does not exist.
 * Used by the login action and the proxy; it does not import `server-only` because
 * the proxy bundle does not support that marker.
 */
export async function fetchAccountState(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<AccountState | null> {
  const { data, error } = await client
    .from("profiles")
    .select("role, status")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.message}`);
  return data;
}
