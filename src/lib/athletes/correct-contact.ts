import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { AccountResult } from "@/lib/accounts/account-schema";
import { saveSharedSection } from "@/lib/accounts/edit-account";
import type { Seen } from "@/lib/onboarding/contact-data";
import { isContactSection } from "@/lib/onboarding/schema";
import type { Database } from "@/lib/supabase/database.types";

import { UUID } from "./schema";

/*
 * An admin corrects the contact, the guardians or the emergency contact of an athlete (ADR-0036,
 * L96), with her own session: save_athlete_contact() checks the active admin, writes only if nobody
 * changed the section in the meantime, and leaves the audit row.
 */
export async function correctAthleteContact(
  session: SupabaseClient<Database>,
  athleteId: string,
  section: unknown,
  values: unknown,
  seen: Seen,
): Promise<AccountResult> {
  if (!UUID.test(athleteId) || !isContactSection(section)) return { status: "error" };
  const { data, error } = await session
    .from("personal_data")
    .select("completed_at")
    .eq("profile_id", athleteId)
    .maybeSingle();
  if (error) throw new Error(`personal_data: ${error.code}`);
  return saveSharedSection(session, athleteId, section, values, seen, { addressRequired: Boolean(data?.completed_at) });
}
