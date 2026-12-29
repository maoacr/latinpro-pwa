"use server";

import { revalidatePath } from "next/cache";

import type { AccountClients } from "@/lib/accounts/provision-account";
import { createCoach } from "@/lib/coaches/create-coach";
import { COACHES_PATH, type CoachFormValues, type CreateCoachResult } from "@/lib/coaches/schema";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/*
 * Server action of the admin coach screens. The caller is checked inside `createCoach`
 * (active admin), so calling the action directly is safe too.
 */

/** "Nuevo entrenador". */
export async function createCoachAction(values: CoachFormValues): Promise<CreateCoachResult> {
  let clients: AccountClients;
  try {
    clients = { session: await createClient(), admin: createAdminClient() };
  } catch (error) {
    console.error(`createCoach: Supabase is not configured: ${String(error)}`);
    return { status: "error" };
  }

  const result = await createCoach(values, clients);
  if (result.status === "created") revalidatePath(COACHES_PATH);
  return result;
}
