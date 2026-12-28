"use server";

import { createAthlete } from "@/lib/athletes/create-athlete";
import type { AthleteFormValues, CreateAthleteResult } from "@/lib/athletes/schema";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/**
 * Server action of "Nueva deportista" (S7). The caller is checked inside
 * `createAthlete` (active admin), so calling the action directly is safe too.
 */
export async function createAthleteAction(values: AthleteFormValues): Promise<CreateAthleteResult> {
  let clients;
  try {
    clients = { session: await createClient(), admin: createAdminClient() };
  } catch (error) {
    console.error(
      `createAthlete: Supabase is not configured: ${error instanceof Error ? error.message : String(error)}`,
    );
    return { status: "error" };
  }
  return createAthlete(values, clients);
}
