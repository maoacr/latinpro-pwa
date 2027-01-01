import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { ContactData, EmergencyContact, HealthData } from "@/lib/coach-athletes/athletes";
import type { PendingChange } from "@/lib/guardians/change";
import { loadPendingChange } from "@/lib/guardians/data";
import { currentConsentDocuments } from "@/lib/onboarding/consent";
import { contradictsMinorMark } from "@/lib/people/age";
import type { Database } from "@/lib/supabase/database.types";

import { type AcceptanceRow, acceptanceRows } from "./acceptances";
import type { AthleteStatus } from "./filters";

/*
 * The record of an athlete that the admin reads (ADR-0022, ADR-0036), with the client of the
 * signed-in admin: the database lets only an active admin read all of it. Each tab reads its own
 * data, so health stays out of the screens that do not show it.
 *
 * Data of minors: errors carry only the table and the code, and nothing is cached.
 */

type Client = SupabaseClient<Database>;

export type RecordGuardian = { name: string; relationship: string; phone: string; isMain: boolean };

export type AthleteRecord = {
  birthDate: string | null;
  contact: ContactData;
  emergency: EmergencyContact | null;
  /** The main one first. */
  guardians: RecordGuardian[];
  /** Another main guardian that an admin asked for and who has not accepted yet (L102). */
  change: PendingChange | null;
  /**
   * "empty": nothing yet. "preloaded": what the academy wrote, which she has not reviewed.
   * "in-progress": she accepted the terms and is filling it in, so an admin only reads it.
   * "complete": she finished her first login.
   */
  state: "empty" | "preloaded" | "in-progress" | "complete";
};

export async function loadAthleteRecord(client: Client, athleteId: string): Promise<AthleteRecord> {
  const [personal, guardians, consent, change] = await Promise.all([
    client
      .from("personal_data")
      .select(
        "birth_date, phone, address, neighborhood, city, emergency_name, emergency_phone, completed_at",
      )
      .eq("profile_id", athleteId)
      .maybeSingle(),
    client
      .from("guardians")
      .select("full_name, relationship, phone, is_primary")
      .eq("athlete_id", athleteId)
      .order("is_primary", { ascending: false }),
    client.from("consents").select("id").eq("profile_id", athleteId).limit(1).maybeSingle(),
    loadPendingChange(client, athleteId),
  ]);
  if (personal.error) throw new Error(`personal_data: ${personal.error.code}`);
  if (guardians.error) throw new Error(`guardians: ${guardians.error.code}`);
  if (consent.error) throw new Error(`consents: ${consent.error.code}`);

  const data = personal.data;
  const record = {
    birthDate: data?.birth_date ?? null,
    contact: {
      phone: data?.phone ?? null,
      address: data?.address ?? null,
      neighborhood: data?.neighborhood ?? null,
      city: data?.city ?? null,
    },
    emergency: data?.emergency_phone ? { name: data.emergency_name ?? "", phone: data.emergency_phone } : null,
    guardians: guardians.data.map((row) => ({
      name: row.full_name,
      relationship: row.relationship,
      phone: row.phone,
      isMain: row.is_primary,
    })),
  };
  // A photo alone also has a row, so the row says nothing by itself.
  const isEmpty =
    !record.birthDate &&
    !record.emergency &&
    !record.guardians.length &&
    Object.values(record.contact).every((value) => !value);
  return {
    ...record,
    change,
    state: data?.completed_at ? "complete" : consent.data ? "in-progress" : isEmpty ? "empty" : "preloaded",
  };
}

/**
 * Whether an admin can ask for another main guardian. Before she finishes her first login, whoever
 * accepts is already the main one; an inactive account could not accept; an adult has none.
 * request_guardian_change() checks the same.
 */
export function canChangeMainGuardian(
  { state, guardians, change, birthDate }: Pick<AthleteRecord, "state" | "guardians" | "change" | "birthDate">,
  { isMinor, status }: { isMinor: boolean; status: AthleteStatus },
  today: string,
): boolean {
  return (
    isMinor &&
    status === "active" &&
    state === "complete" &&
    change === null &&
    guardians.some(({ isMain }) => isMain) &&
    !contradictsMinorMark(birthDate ?? "", isMinor, today)
  );
}

export async function loadAthleteHealth(client: Client, athleteId: string): Promise<HealthData> {
  const { data, error } = await client
    .from("health_data")
    .select("allergies, conditions, medications, eps, blood_type")
    .eq("profile_id", athleteId)
    .maybeSingle();
  if (error) throw new Error(`health_data: ${error.code}`);
  return {
    allergies: data?.allergies ?? null,
    conditions: data?.conditions ?? null,
    medications: data?.medications ?? null,
    eps: data?.eps ?? null,
    bloodType: data?.blood_type ?? null,
  };
}

export async function loadAcceptances(client: Client, athleteId: string): Promise<AcceptanceRow[]> {
  const [published, accepted] = await Promise.all([
    currentConsentDocuments(client),
    client
      .from("consents")
      .select("accepted_at, guardian_full_name, guardian_relationship, legal_documents!inner(id, kind, version, title)")
      .eq("profile_id", athleteId),
  ]);
  if (accepted.error) throw new Error(`consents: ${accepted.error.code}`);
  return acceptanceRows(
    published,
    accepted.data.flatMap(({ legal_documents: { kind, ...document }, ...row }) =>
      // The permission of photos is answered apart and has its own card (ADR-0040).
      kind === "image_use_minor" || kind === "image_use_adult"
        ? []
        : [
            {
              ...document,
              kind,
              acceptedAt: row.accepted_at,
              guardian: row.guardian_full_name
                ? { name: row.guardian_full_name, relationship: row.guardian_relationship }
                : null,
            },
          ],
    ),
  );
}
