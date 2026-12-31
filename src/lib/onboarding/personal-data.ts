import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { DocType } from "@/lib/accounts/doc-types";
import { type Address, type AddressValues, EMPTY_ADDRESS, formatAddress } from "@/lib/address/address";
import { type PersonName, type PersonNameValues, fullName, nameValues } from "@/lib/people/full-name";
import type { Database } from "@/lib/supabase/database.types";

import type { DataStep, ParsedGuardianContact, ParsedStep, StepValues } from "./schema";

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

export type SavedGuardian = { name: string; relationship: string; phone: string };

export type DataContext = {
  isMinor: boolean;
  profile: ProfileIdentity;
  values: StepValues;
  /** Required data of each step is saved (health is always optional). */
  complete: Record<DataStep, boolean>;
  /** Any health field answered. */
  healthAnswered: boolean;
  /** The guardians as they are saved, also the names that could not be split in parts. */
  guardians: { main: SavedGuardian | null; second: SavedGuardian | null };
  /** The academy wrote some of it at registration, and she has not reviewed it yet (ADR-0036). */
  isPreloaded: boolean;
  /** Same for the emergency contact. */
  emergencyName: string | null;
};

type PersonalRow = Database["public"]["Tables"]["personal_data"]["Row"];

const text = (value: string | null | undefined) => value ?? "";

/** Columns of a name by parts, the same in guardians and (with a prefix) in the rest. */
export const nameColumns = (name: PersonName) => ({
  full_name: fullName(name),
  first_name: name.firstName,
  second_name: name.secondName,
  first_surname: name.firstSurname,
  second_surname: name.secondSurname,
});

export const addressColumns = (address: Address) => ({
  address: formatAddress(address),
  address_road_type: address.roadType,
  address_road_number: address.roadNumber,
  address_road_suffix: address.roadSuffix,
  address_cross_number: address.crossNumber,
  address_cross_suffix: address.crossSuffix,
  address_plate: address.plate,
  address_other: address.addressOther,
  address_place_type: address.placeType,
  address_place_name: address.placeName,
  address_tower: address.tower,
  address_floor: address.floor,
  address_unit: address.unit,
  address_detail: address.addressDetail,
});

export const emergencyColumns = ({ name, phone }: ParsedStep["emergencia"]) => ({
  emergency_name: fullName(name),
  emergency_first_name: name.firstName,
  emergency_second_name: name.secondName,
  emergency_first_surname: name.firstSurname,
  emergency_second_surname: name.secondSurname,
  emergency_phone: phone,
});

/** An address saved before it had parts opens whole, as one without nomenclature. */
function addressValues(row: PersonalRow | null): AddressValues {
  if (!row?.address) return EMPTY_ADDRESS;
  if (!row.address_road_type) return { ...EMPTY_ADDRESS, roadType: "other", addressOther: row.address };
  return {
    roadType: row.address_road_type,
    roadNumber: text(row.address_road_number),
    roadSuffix: text(row.address_road_suffix),
    crossNumber: text(row.address_cross_number),
    crossSuffix: text(row.address_cross_suffix),
    plate: text(row.address_plate),
    addressOther: text(row.address_other),
    placeType: text(row.address_place_type),
    placeName: text(row.address_place_name),
    tower: text(row.address_tower),
    floor: text(row.address_floor),
    unit: text(row.address_unit),
    addressDetail: text(row.address_detail),
  };
}

type GuardianNameRow = {
  full_name: string;
  first_name: string | null;
  second_name: string | null;
  first_surname: string | null;
  second_surname: string | null;
};

const guardianName = (row: GuardianNameRow | undefined): PersonNameValues =>
  nameValues(
    {
      firstName: row?.first_name ?? null,
      secondName: row?.second_name ?? null,
      firstSurname: row?.first_surname ?? null,
      secondSurname: row?.second_surname ?? null,
    },
    row?.full_name,
  );

const savedGuardian = (
  row: { full_name: string; relationship: string; phone: string } | undefined,
): SavedGuardian | null => row ? { name: row.full_name, relationship: row.relationship, phone: row.phone } : null;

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
      .select("full_name, first_name, second_name, first_surname, second_surname, relationship, phone, is_primary")
      .eq("athlete_id", userId)
      .order("created_at"),
    client
      .from("consents")
      .select(
        "full_name:guardian_full_name, first_name:guardian_first_name, second_name:guardian_second_name, first_surname:guardian_first_surname, second_surname:guardian_second_surname, relationship:guardian_relationship",
      )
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
  const secondName = guardianName(second);
  const emergencyName = nameValues(
    {
      firstName: p?.emergency_first_name ?? null,
      secondName: p?.emergency_second_name ?? null,
      firstSurname: p?.emergency_first_surname ?? null,
      secondSurname: p?.emergency_second_surname ?? null,
    },
    p?.emergency_name,
  );
  const accepted = consent.data ? { ...consent.data, full_name: text(consent.data.full_name) } : undefined;

  const values: StepValues = {
    identidad: {
      secondName: text(profile.data.second_name),
      secondSurname: text(profile.data.second_surname),
      birthDate: text(p?.birth_date),
    },
    contacto: {
      phone: text(p?.phone),
      ...addressValues(p),
      neighborhood: text(p?.neighborhood),
      city: text(p?.city),
    },
    acudiente: {
      // Prefilled from the consent the guardian gave (ADR-0021).
      relationship: primary?.relationship ?? text(accepted?.relationship),
      ...guardianName(primary ?? accepted),
      phone: text(primary?.phone),
      hasSecond: Boolean(second),
      secondRelationship: text(second?.relationship),
      secondFirstName: secondName.firstName,
      secondSecondName: secondName.secondName,
      secondFirstSurname: secondName.firstSurname,
      secondSecondSurname: secondName.secondSurname,
      secondPhone: text(second?.phone),
    },
    emergencia: {
      emergencyFirstName: emergencyName.firstName,
      emergencySecondName: emergencyName.secondName,
      emergencyFirstSurname: emergencyName.firstSurname,
      emergencySecondSurname: emergencyName.secondSurname,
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
    guardians: { main: savedGuardian(primary), second: savedGuardian(second) },
    isPreloaded: Boolean(p?.preloaded_at),
    emergencyName: p?.emergency_name ?? null,
    healthAnswered: Boolean(h && (h.eps || h.blood_type || h.allergies || h.conditions || h.medications)),
  };
}

export async function upsertPersonal(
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
  const fromConsent = consent.data && sameName(consent.data.guardian_full_name, fullName(data.primary.name));
  const primaryRow = {
    athlete_id: userId,
    ...nameColumns(data.primary.name),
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

  await saveSecondGuardian(client, userId, secondId, data.second);
}

async function saveSecondGuardian(
  client: Client,
  userId: string,
  currentId: string | undefined,
  second: ParsedStep["acudiente"]["second"],
) {
  if (second) {
    const row = {
      athlete_id: userId,
      ...nameColumns(second.name),
      relationship: second.relationship,
      phone: second.phone,
      is_primary: false,
    };
    const write = currentId
      ? await client.from("guardians").update(row).eq("id", currentId)
      : await client.from("guardians").insert(row);
    if (write.error) fail("guardians", write.error);
  } else if (currentId) {
    const removed = await client.from("guardians").delete().eq("id", currentId);
    if (removed.error) fail("guardians", removed.error);
  }
}

/** "Mi cuenta": the phone of the main guardian, and the second one. */
export async function saveGuardianContact(
  client: Client,
  userId: string,
  { phone, second }: ParsedGuardianContact,
): Promise<void> {
  const { data, error } = await client
    .from("guardians")
    .update({ phone })
    .eq("athlete_id", userId)
    .eq("is_primary", true)
    .select("id");
  if (error) fail("guardians", error);
  if (!data.length) throw new Error("guardians: no main guardian");
  const current = await client.from("guardians").select("id").eq("athlete_id", userId).eq("is_primary", false).maybeSingle();
  if (current.error) fail("guardians", current.error);
  await saveSecondGuardian(client, userId, current.data?.id, second);
}

/** Fills in the second name and surname that are missing; the ones the academy registered stay. */
export async function fillMissingNames(
  client: Client,
  userId: string,
  given: Pick<PersonName, "secondName" | "secondSurname">,
): Promise<void> {
  const { data: profile, error } = await client
    .from("profiles")
    .select("second_name, second_surname")
    .eq("id", userId)
    .single();
  if (error) fail("profiles", error);
  const names: { second_name?: string; second_surname?: string } = {};
  if (!profile.second_name && given.secondName) names.second_name = given.secondName;
  if (!profile.second_surname && given.secondSurname) names.second_surname = given.secondSurname;
  if (!Object.keys(names).length) return;
  const updated = await client.from("profiles").update(names).eq("id", userId);
  if (updated.error) fail("profiles", updated.error);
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
      await fillMissingNames(client, userId, identity);
      await upsertPersonal(client, userId, { birth_date: identity.birthDate, preloaded_at: null });
      return;
    }
    case "contacto": {
      const contact = data as ParsedStep["contacto"];
      await upsertPersonal(client, userId, {
        phone: contact.phone,
        ...addressColumns(contact.address),
        neighborhood: contact.neighborhood,
        city: contact.city,
      });
      return;
    }
    case "acudiente":
      await saveGuardians(client, userId, data as ParsedStep["acudiente"]);
      return;
    case "emergencia":
      await upsertPersonal(client, userId, emergencyColumns(data as ParsedStep["emergencia"]));
      return;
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
