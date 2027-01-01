import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { addressColumns, emergencyColumns, guardianColumns } from "@/lib/onboarding/contact-data";
import type { Database, Json } from "@/lib/supabase/database.types";

import type { ParsedAdditionalData } from "./additional-data";

/**
 * Saves the data that the academy already has of an athlete who was just registered (ADR-0036), with
 * the session of the admin: the database checks the role, takes it only before her first login and
 * audits it.
 */
export function registerAthleteData(
  session: SupabaseClient<Database>,
  athleteId: string,
  { birthDate, phone, home, guardian, emergency }: ParsedAdditionalData,
) {
  const personal: Json = {
    birth_date: birthDate,
    phone,
    ...(home ? { ...addressColumns(home.address), neighborhood: home.neighborhood, city: home.city } : {}),
    ...(emergency ? emergencyColumns(emergency) : {}),
  };
  const guardians: Json = guardian
    ? [guardian.primary, guardian.second].filter((person) => person !== null).map(guardianColumns)
    : [];
  return session.rpc("register_athlete_data", {
    p_athlete_id: athleteId,
    p_personal: personal,
    p_guardians: guardians,
  });
}
