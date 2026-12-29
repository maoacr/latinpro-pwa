import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

export type OnboardingState = {
  /** Accepted the latest published terms and data policy (public.current_consents_ok). */
  consentsOk: boolean;
  /** personal_data.completed_at is set. */
  personalDataDone: boolean;
  /**
   * Athletes (S2, ADR-0013): she has no plan selection and there are active packages of
   * her enrollments to choose from. Without packages (the admin has not assigned her
   * modality/level or its packages yet) the plan step cannot block her.
   */
  planPending: boolean;
};

/**
 * First-login state of the signed-in user (S9, S2), read with her own client (RLS:
 * her own plan selections; athletes read only the active packages of their
 * enrollments). Used by the proxy and the /bienvenida pages; it does not import
 * `server-only` because the proxy bundle does not support that marker. Errors throw
 * (fail closed). The plan state only matters for athletes.
 */
export async function fetchOnboardingState(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<OnboardingState> {
  const [consents, personal, selection, packages] = await Promise.all([
    client.rpc("current_consents_ok", { p_profile_id: userId }),
    client.from("personal_data").select("completed_at").eq("profile_id", userId).maybeSingle(),
    client.from("plan_selections").select("id").eq("athlete_id", userId).limit(1),
    client.from("packages").select("id").eq("active", true).limit(1),
  ]);
  if (consents.error) throw new Error(`current_consents_ok: ${consents.error.code}`);
  if (personal.error) throw new Error(`personal_data: ${personal.error.code}`);
  if (selection.error) throw new Error(`plan_selections: ${selection.error.code}`);
  if (packages.error) throw new Error(`packages: ${packages.error.code}`);
  return {
    consentsOk: consents.data === true,
    personalDataDone: Boolean(personal.data?.completed_at),
    planPending: selection.data.length === 0 && packages.data.length > 0,
  };
}
