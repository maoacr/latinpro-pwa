import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { fillMissingNames, saveGuardianContact, saveStep, upsertPersonal } from "@/lib/onboarding/personal-data";
import { type DataStep, parseGuardianContact, parseStep } from "@/lib/onboarding/schema";
import type { Database } from "@/lib/supabase/database.types";

import { type AccountResult, type StaffRole, parseStaff } from "./account-schema";

/*
 * Changes of "Mi cuenta" (ADR-0035), written with the session of the person: the database lets
 * her change only her own row and only what is hers, and leaves the audit row. Errors thrown here
 * carry only the table and the Postgres code.
 */

type Client = SupabaseClient<Database>;

const SAVED: AccountResult = { status: "saved" };

/** The main guardian exists since the first login, or is missing in an account that became a minor. */
async function guardianState(client: Client, userId: string) {
  const [profile, guardian] = await Promise.all([
    client.from("profiles").select("is_minor").eq("id", userId).single(),
    client.from("guardians").select("id").eq("athlete_id", userId).eq("is_primary", true).maybeSingle(),
  ]);
  if (profile.error) throw new Error(`profiles: ${profile.error.code}`);
  if (guardian.error) throw new Error(`guardians: ${guardian.error.code}`);
  return { isMinor: profile.data.is_minor, hasMain: guardian.data !== null };
}

/** One section of the data of the signed-in athlete, with the rules of the first login. */
export async function saveSection(
  client: Client,
  userId: string,
  section: DataStep,
  values: unknown,
): Promise<AccountResult> {
  if (section === "acudiente") {
    const { isMinor, hasMain } = await guardianState(client, userId);
    if (!isMinor) return { status: "error" };
    if (hasMain) {
      const contact = parseGuardianContact(values);
      if (!contact.success) return { status: "invalid", fieldErrors: contact.fieldErrors };
      await saveGuardianContact(client, userId, contact.data);
      return SAVED;
    }
  }
  const parsed = parseStep(section, values);
  if (!parsed.success) return { status: "invalid", fieldErrors: parsed.fieldErrors };
  await saveStep(client, userId, section, parsed.data);
  return SAVED;
}

/** Names and phone of the signed-in coach or admin. */
export async function saveStaff(
  client: Client,
  userId: string,
  role: StaffRole,
  values: unknown,
): Promise<AccountResult> {
  const parsed = parseStaff(values);
  if (!parsed.success) return { status: "invalid", fieldErrors: parsed.fieldErrors };
  const { phone, ...names } = parsed.data;

  if (role === "coach") {
    await fillMissingNames(client, userId, names);
  } else {
    const { error } = await client
      .from("profiles")
      .update({
        first_name: names.firstName,
        second_name: names.secondName,
        first_surname: names.firstSurname,
        second_surname: names.secondSurname,
      })
      .eq("id", userId);
    if (error) throw new Error(`profiles: ${error.code}`);
  }
  await upsertPersonal(client, userId, { phone });
  return SAVED;
}
