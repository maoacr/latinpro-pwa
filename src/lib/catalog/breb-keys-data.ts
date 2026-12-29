import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

/** Every Bre-B key (active or not) for Settings; RLS lets only an admin see inactive ones. */
export async function loadAllBrebKeys(client: SupabaseClient<Database>) {
  const { data, error } = await client
    .from("breb_keys")
    .select("id, label, key, account_holder, active")
    .order("created_at", { ascending: true });
  if (error) throw new Error(`breb_keys: ${error.code}`);
  return data.map((row) => ({
    id: row.id,
    label: row.label,
    key: row.key,
    accountHolder: row.account_holder,
    active: row.active,
  }));
}
