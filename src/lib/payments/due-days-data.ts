import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { DEFAULT_LAST_DAY, type DueDays, everyMonth } from "./due-days";

/** The setting payment_due_end_day and the months the admin changed after it (payment_due_days). */
export async function loadDueDays(client: SupabaseClient<Database>): Promise<DueDays> {
  const [setting, changes] = await Promise.all([
    client.from("settings").select("value").eq("key", "payment_due_end_day").maybeSingle(),
    client.from("payment_due_days").select("from_month, last_day"),
  ]);
  if (setting.error) throw new Error(`settings: ${setting.error.code}`);
  if (changes.error) throw new Error(`payment_due_days: ${changes.error.code}`);
  const first = Number(setting.data?.value);
  return [
    ...everyMonth(Number.isInteger(first) && first >= 1 ? first : DEFAULT_LAST_DAY),
    ...changes.data.map((row) => ({ fromMonth: row.from_month, lastDay: row.last_day })),
  ];
}
