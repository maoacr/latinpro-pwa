import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { UUID } from "@/lib/athletes/schema";
import type { Database } from "@/lib/supabase/database.types";

import type { AccountLock, LockedAccounts, UnlockResult } from "./account-lock";

/*
 * Locks of the login, with the session of the admin (L97). The attempts are only for the service
 * role; these database functions check the active admin and answer no address of anybody.
 */

type Client = SupabaseClient<Database>;

const lockSchema = z.object({
  account: z.object({ failures: z.number(), until: z.string() }).nullable(),
  network: z.object({ until: z.string() }).nullable(),
});

export async function loadAccountLock(client: Client, profileId: string): Promise<AccountLock> {
  const { data, error } = await client.rpc("account_lock", { p_profile_id: profileId });
  if (error) throw new Error(`account_lock: ${error.code}`);
  return lockSchema.parse(data);
}

const lockedSchema = z.object({
  accounts: z.array(
    z.object({
      id: z.string(),
      role: z.enum(["admin", "coach", "athlete"]),
      name: z.string(),
      failures: z.number(),
      until: z.string(),
    }),
  ),
  networks: z.object({ count: z.number(), until: z.string().nullable() }),
});

export async function loadLockedAccounts(client: Client): Promise<LockedAccounts> {
  const { data, error } = await client.rpc("locked_accounts");
  if (error) throw new Error(`locked_accounts: ${error.code}`);
  return lockedSchema.parse(data);
}

const unlockedSchema = z.object({ status: z.enum(["saved", "open", "not_found"]) });

export async function unlockAccount(client: Client, profileId: string): Promise<UnlockResult> {
  if (!UUID.test(profileId)) return { status: "not-found" };
  const { data, error } = await client.rpc("unlock_account", { p_profile_id: profileId });
  if (error) {
    if (error.code === "42501") return { status: "forbidden" };
    console.error(`unlock_account: ${error.code}`);
    return { status: "error" };
  }
  const { status } = unlockedSchema.parse(data);
  return { status: status === "not_found" ? "not-found" : status };
}
