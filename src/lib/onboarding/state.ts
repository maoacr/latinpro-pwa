import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

export type OnboardingState = {
  /** Accepted the latest published terms and data policy (public.current_consents_ok). */
  consentsOk: boolean;
  /** personal_data.completed_at is set. */
  personalDataDone: boolean;
};

/**
 * First-login state of the signed-in user (S9), read with her own client (RLS). Used
 * by the proxy and the /bienvenida pages; it does not import `server-only` because
 * the proxy bundle does not support that marker. Errors throw (fail closed).
 */
export async function fetchOnboardingState(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<OnboardingState> {
  const [consents, personal] = await Promise.all([
    client.rpc("current_consents_ok", { p_profile_id: userId }),
    client.from("personal_data").select("completed_at").eq("profile_id", userId).maybeSingle(),
  ]);
  if (consents.error) throw new Error(`current_consents_ok: ${consents.error.code}`);
  if (personal.error) throw new Error(`personal_data: ${personal.error.code}`);
  return {
    consentsOk: consents.data === true,
    personalDataDone: Boolean(personal.data?.completed_at),
  };
}
