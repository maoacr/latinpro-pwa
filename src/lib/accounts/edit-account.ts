import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { parseContactChange } from "@/lib/onboarding/contact-change";
import { type ContactAnswer, type Seen, saveContact } from "@/lib/onboarding/contact-data";
import { fillMissingNames, saveStep, upsertPersonal } from "@/lib/onboarding/personal-data";
import { type ContactSection, type DataStep, isContactSection, parseStep } from "@/lib/onboarding/schema";
import type { Database } from "@/lib/supabase/database.types";

import { type AccountResult, type StaffRole, parseStaff } from "./account-schema";

/*
 * Changes of "Mi cuenta" (ADR-0035), written with the session of the person: the database lets
 * her change only her own row and only what is hers, and leaves the audit row. Errors thrown here
 * carry only the table and the Postgres code.
 */

type Client = SupabaseClient<Database>;

const SAVED: AccountResult = { status: "saved" };

const RESULT: Record<ContactAnswer, AccountResult> = {
  saved: SAVED,
  changed: { status: "changed" },
  in_progress: { status: "filling-in" },
  not_found: { status: "error" },
};

/**
 * Saves a section that the athlete and an admin both change, with the session of whoever does it.
 * `seen` is the section as the form showed it: if somebody saved it since, nothing is written.
 */
export async function saveSharedSection(
  client: Client,
  athleteId: string,
  section: ContactSection,
  values: unknown,
  seen: Seen,
  rules: { addressRequired: boolean },
): Promise<AccountResult> {
  const parsed = parseContactChange(section, values, rules);
  if (!parsed.success) return { status: "invalid", fieldErrors: parsed.fieldErrors };
  return RESULT[await saveContact(client, athleteId, seen, parsed.data)];
}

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

/**
 * One section of the data of the signed-in athlete, with the rules of the first login. `seen` is the
 * section as the form showed it, for the ones that an admin also corrects.
 */
export async function saveSection(
  client: Client,
  userId: string,
  section: DataStep,
  values: unknown,
  seen: Seen,
): Promise<AccountResult> {
  const guardian = section === "acudiente" ? await guardianState(client, userId) : null;
  if (guardian && !guardian.isMinor) return { status: "error" };
  // Without a main guardian she writes the whole of it, which an admin never does.
  if (isContactSection(section) && guardian?.hasMain !== false) {
    return saveSharedSection(client, userId, section, values, seen, { addressRequired: true });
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
