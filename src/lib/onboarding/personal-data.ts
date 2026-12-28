import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import type { DataStep, DocType, ParsedStep, StepValues } from "./schema";

/*
 * Personal data form of the first login (S9, ADR-0022), saved step by step with the
 * signed-in user's client (RLS: she writes only her own rows). Errors carry only the
 * Postgres error code: never personal data.
 */

type Client = SupabaseClient<Database>;

export type ProfileIdentity = {
  firstName: string;
  secondName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  docType: DocType;
  docNumber: string;
};

export type DataContext = {
  isMinor: boolean;
  profile: ProfileIdentity;
  values: StepValues;
  /** Required data of each step is saved (health is always optional). */
  complete: Record<DataStep, boolean>;
  /** Any health field answered. */
  healthAnswered: boolean;
};

const text = (value: string | null | undefined) => value ?? "";

function fail(table: string, error: { code: string }): never {
  throw new Error(`${table}: ${error.code}`);
}

export async function loadDataContext(client: Client, userId: string): Promise<DataContext> {
  const [profile, personal, health, guardians, consent] = await Promise.all([
    client
      .from("profiles")
      .select("is_minor, first_name, second_name, first_surname, second_surname, doc_type, doc_number")
      .eq("id", userId)
      .single(),
    client.from("personal_data").select("*").eq("profile_id", userId).maybeSingle(),
    client.from("health_data").select("*").eq("profile_id", userId).maybeSingle(),
    client
      .from("guardians")
      .select("full_name, relationship, phone, is_primary")
      .eq("athlete_id", userId)
      .order("created_at"),
    client
      .from("consents")
      .select("guardian_full_name, guardian_relationship")
      .eq("profile_id", userId)
      .not("guardian_full_name", "is", null)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (profile.error) fail("profiles", profile.error);
  if (personal.error) fail("personal_data", personal.error);
  if (health.error) fail("health_data", health.error);
  if (guardians.error) fail("guardians", guardians.error);
  if (consent.error) fail("consents", consent.error);

  const p = personal.data;
  const h = health.data;
  const primary = guardians.data?.find((g) => g.is_primary);
  const second = guardians.data?.find((g) => !g.is_primary);

  const values: StepValues = {
    identidad: {
      secondName: text(profile.data.second_name),
      secondSurname: text(profile.data.second_surname),
      birthDate: text(p?.birth_date),
    },
    contacto: {
      phone: text(p?.phone),
      address: text(p?.address),
      neighborhood: text(p?.neighborhood),
      city: text(p?.city),
    },
    acudiente: {
      // Prefilled from the consent the guardian gave (ADR-0021).
      relationship: primary?.relationship ?? text(consent.data?.guardian_relationship),
      fullName: primary?.full_name ?? text(consent.data?.guardian_full_name),
      phone: text(primary?.phone),
      hasSecond: Boolean(second),
      secondRelationship: text(second?.relationship),
      secondFullName: text(second?.full_name),
      secondPhone: text(second?.phone),
    },
    emergencia: {
      emergencyName: text(p?.emergency_name),
      emergencyPhone: text(p?.emergency_phone),
    },
    salud: {
      eps: text(h?.eps),
      bloodType: text(h?.blood_type),
      allergies: text(h?.allergies),
      conditions: text(h?.conditions),
      medications: text(h?.medications),
    },
  };

  return {
    isMinor: profile.data.is_minor,
    profile: {
      firstName: profile.data.first_name,
      secondName: profile.data.second_name,
      firstSurname: profile.data.first_surname,
      secondSurname: profile.data.second_surname,
      docType: profile.data.doc_type,
      docNumber: profile.data.doc_number,
    },
    values,
    complete: {
      identidad: Boolean(p?.birth_date),
      contacto: Boolean(p?.address && p.neighborhood && p.city),
      acudiente: Boolean(primary?.phone),
      emergencia: Boolean(p?.emergency_name && p.emergency_phone),
      salud: true,
    },
    healthAnswered: Boolean(h && (h.eps || h.blood_type || h.allergies || h.conditions || h.medications)),
  };
}

async function upsertPersonal(
  client: Client,
  userId: string,
  values: Partial<Database["public"]["Tables"]["personal_data"]["Insert"]>,
) {
  const { error } = await client
    .from("personal_data")
    .upsert({ ...values, profile_id: userId }, { onConflict: "profile_id" });
  if (error) fail("personal_data", error);
}

const sameName = (a: string | null | undefined, b: string) =>
  (a ?? "").trim().toLocaleLowerCase("es-CO") === b.trim().toLocaleLowerCase("es-CO");

async function saveGuardians(client: Client, userId: string, data: ParsedStep["acudiente"]) {
  const [existing, consent] = await Promise.all([
    client.from("guardians").select("id, is_primary").eq("athlete_id", userId),
    client
      .from("consents")
      .select("guardian_full_name, guardian_doc_type, guardian_doc_number")
      .eq("profile_id", userId)
      .not("guardian_full_name", "is", null)
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (existing.error) fail("guardians", existing.error);
  if (consent.error) fail("consents", consent.error);

  // The document comes from the consent, when the primary guardian is the person who
  // accepted it (ADR-0021).
  const fromConsent = consent.data && sameName(consent.data.guardian_full_name, data.primary.fullName);
  const primaryRow = {
    athlete_id: userId,
    full_name: data.primary.fullName,
    relationship: data.primary.relationship,
    phone: data.primary.phone,
    doc_type: fromConsent ? consent.data!.guardian_doc_type : null,
    doc_number: fromConsent ? consent.data!.guardian_doc_number : null,
    is_primary: true,
  };
  const primaryId = existing.data?.find((g) => g.is_primary)?.id;
  const secondId = existing.data?.find((g) => !g.is_primary)?.id;

  const primaryWrite = primaryId
    ? await client.from("guardians").update(primaryRow).eq("id", primaryId)
    : await client.from("guardians").insert(primaryRow);
  if (primaryWrite.error) fail("guardians", primaryWrite.error);

  if (data.second) {
    const secondRow = {
      athlete_id: userId,
      full_name: data.second.fullName,
      relationship: data.second.relationship,
      phone: data.second.phone,
      is_primary: false,
    };
    const write = secondId
      ? await client.from("guardians").update(secondRow).eq("id", secondId)
      : await client.from("guardians").insert(secondRow);
    if (write.error) fail("guardians", write.error);
  } else if (secondId) {
    const removed = await client.from("guardians").delete().eq("id", secondId);
    if (removed.error) fail("guardians", removed.error);
  }
}

/** Saves one step (progress is kept between visits). */
export async function saveStep<S extends DataStep>(
  client: Client,
  userId: string,
  step: S,
  data: ParsedStep[S],
): Promise<void> {
  switch (step) {
    case "identidad": {
      const identity = data as ParsedStep["identidad"];
      // The athlete may add a missing second name/surname; values set by the club stay.
      const { data: profile, error } = await client
        .from("profiles")
        .select("second_name, second_surname")
        .eq("id", userId)
        .single();
      if (error) fail("profiles", error);
      const names: { second_name?: string | null; second_surname?: string | null } = {};
      if (!profile.second_name && identity.secondName) names.second_name = identity.secondName;
      if (!profile.second_surname && identity.secondSurname) names.second_surname = identity.secondSurname;
      if (Object.keys(names).length) {
        const updated = await client.from("profiles").update(names).eq("id", userId);
        if (updated.error) fail("profiles", updated.error);
      }
      await upsertPersonal(client, userId, { birth_date: identity.birthDate });
      return;
    }
    case "contacto": {
      const contact = data as ParsedStep["contacto"];
      await upsertPersonal(client, userId, {
        phone: contact.phone,
        address: contact.address,
        neighborhood: contact.neighborhood,
        city: contact.city,
      });
      return;
    }
    case "acudiente":
      await saveGuardians(client, userId, data as ParsedStep["acudiente"]);
      return;
    case "emergencia": {
      const emergency = data as ParsedStep["emergencia"];
      await upsertPersonal(client, userId, {
        emergency_name: emergency.emergencyName,
        emergency_phone: emergency.emergencyPhone,
      });
      return;
    }
    case "salud": {
      const health = data as ParsedStep["salud"];
      const { error } = await client.from("health_data").upsert(
        {
          profile_id: userId,
          eps: health.eps,
          blood_type: health.bloodType,
          allergies: health.allergies,
          conditions: health.conditions,
          medications: health.medications,
        },
        { onConflict: "profile_id" },
      );
      if (error) fail("health_data", error);
    }
  }
}

/**
 * Marks the personal data as completed. The database checks the required fields and,
 * for minors, the primary guardian; a missing piece returns "incomplete".
 */
export async function completeData(client: Client, userId: string): Promise<"completed" | "incomplete"> {
  const { data, error } = await client
    .from("personal_data")
    .update({ completed_at: new Date().toISOString() })
    .eq("profile_id", userId)
    .is("completed_at", null)
    .select("profile_id");
  if (error) {
    if (error.code === "23514") return "incomplete";
    fail("personal_data", error);
  }
  if (data?.length) return "completed";
  // Already completed (double submit) or no row yet.
  const { data: row, error: readError } = await client
    .from("personal_data")
    .select("completed_at")
    .eq("profile_id", userId)
    .maybeSingle();
  if (readError) fail("personal_data", readError);
  return row?.completed_at ? "completed" : "incomplete";
}
