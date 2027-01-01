import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { DocType } from "@/lib/accounts/doc-types";
import { type AddressValues, EMPTY_ADDRESS } from "@/lib/address/address";
import { HEALTH_SELECT, type HealthData, type HealthRow, toHealthColumns, toHealthData } from "@/lib/health/health-data";
import { toInjuryValues } from "@/lib/health/injuries";
import { type PersonName, type PersonNameValues, nameValues } from "@/lib/people/full-name";
import type { Database } from "@/lib/supabase/database.types";

import {
  type Seen,
  guardianColumns,
  pick,
  seenContact,
  seenEmergency,
  seenGuardians,
} from "./contact-data";
import type { ContactSection, DataStep, ParsedStep, StepValues } from "./schema";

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
  health: HealthData;
  /**
   * The guardians as they are saved, also the names that could not be split in parts. The main one
   * has no phone yet when she accepted the terms and was not registered before.
   */
  guardians: { main: SavedGuardian | null; second: SavedGuardian | null };
  /** The academy wrote some of it at registration, and she has not reviewed it yet (ADR-0036). */
  isPreloaded: boolean;
  /** Same for the emergency contact. */
  emergencyName: string | null;
  /** Each section as it is saved, so an older copy of its form never overwrites it. */
  seen: Record<DataStep, Seen>;
};

type PersonalRow = Database["public"]["Tables"]["personal_data"]["Row"];

const text = (value: string | null | undefined) => value ?? "";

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

const GUARDIAN_COLUMNS =
  "full_name, first_name, second_name, first_surname, second_surname, relationship, phone, is_primary";

type GuardianRow = GuardianNameRow & { relationship: string; phone: string; is_primary: boolean };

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

const contactValues = (row: PersonalRow | null): StepValues["contacto"] => ({
  phone: text(row?.phone),
  ...addressValues(row),
  neighborhood: text(row?.neighborhood),
  city: text(row?.city),
});

function guardianValues(
  primary: GuardianRow | undefined,
  second: GuardianRow | undefined,
  /** Who accepted the terms, while there is no main guardian. */
  accepted?: GuardianNameRow & { relationship: string | null },
): StepValues["acudiente"] {
  const secondName = guardianName(second);
  return {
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
  };
}

function emergencyValues(row: PersonalRow | null): StepValues["emergencia"] {
  const name = nameValues(
    {
      firstName: row?.emergency_first_name ?? null,
      secondName: row?.emergency_second_name ?? null,
      firstSurname: row?.emergency_first_surname ?? null,
      secondSurname: row?.emergency_second_surname ?? null,
    },
    row?.emergency_name,
  );
  return {
    emergencyFirstName: name.firstName,
    emergencySecondName: name.secondName,
    emergencyFirstSurname: name.firstSurname,
    emergencySecondSurname: name.secondSurname,
    emergencyPhone: text(row?.emergency_phone),
  };
}

const healthValues = (health: HealthData): StepValues["salud"] => ({
  eps: text(health.eps),
  bloodType: text(health.bloodType),
  allergies: text(health.allergies),
  medications: text(health.medications),
  hasInjuries: health.injuries.length > 0,
  injuries: health.injuries.map(toInjuryValues),
  hasConditions: health.medicalConditions !== null,
  medicalConditions: text(health.medicalConditions),
  earlierText: text(health.earlierText),
});

/** Her health as it is saved, always with the same order of keys, so two copies can be compared. */
const seenHealth = (row: HealthRow | null): Seen => toHealthColumns(toHealthData(row));

const seenOf = (
  personal: PersonalRow | null,
  primary: { full_name: string; phone: string | null } | undefined,
  second: GuardianRow | undefined,
): ContactContext["seen"] => ({
  contacto: seenContact(personal),
  acudiente: seenGuardians(primary, second),
  emergencia: seenEmergency(personal),
});

export type ContactContext = Pick<DataContext, "isMinor"> & {
  seen: Record<ContactSection, Seen>;
  values: Pick<StepValues, ContactSection>;
  main: SavedGuardian | null;
  emergency: { name: string; phone: string } | null;
  /** She finished her first login, so what is required cannot be left empty. */
  isComplete: boolean;
  /** She accepted the terms and is filling in her data: it is hers until she finishes. */
  isFillingIn: boolean;
};

/** What an admin corrects of an athlete (ADR-0036), without reading her health. */
export async function loadContactContext(client: Client, athleteId: string): Promise<ContactContext> {
  const [profile, personal, guardians, consent] = await Promise.all([
    client.from("profiles").select("is_minor").eq("id", athleteId).single(),
    client.from("personal_data").select("*").eq("profile_id", athleteId).maybeSingle(),
    client.from("guardians").select(GUARDIAN_COLUMNS).eq("athlete_id", athleteId).order("created_at"),
    client.from("consents").select("id").eq("profile_id", athleteId).limit(1).maybeSingle(),
  ]);
  if (profile.error) fail("profiles", profile.error);
  if (personal.error) fail("personal_data", personal.error);
  if (guardians.error) fail("guardians", guardians.error);
  if (consent.error) fail("consents", consent.error);

  const primary = guardians.data.find((row) => row.is_primary);
  const second = guardians.data.find((row) => !row.is_primary);
  const isComplete = Boolean(personal.data?.completed_at);
  return {
    isMinor: profile.data.is_minor,
    values: {
      contacto: contactValues(personal.data),
      acudiente: guardianValues(primary, second),
      emergencia: emergencyValues(personal.data),
    },
    seen: seenOf(personal.data, primary, second),
    main: savedGuardian(primary),
    emergency: personal.data?.emergency_phone
      ? { name: text(personal.data.emergency_name), phone: personal.data.emergency_phone }
      : null,
    isComplete,
    isFillingIn: !isComplete && consent.data !== null,
  };
}

export async function loadDataContext(client: Client, userId: string): Promise<DataContext> {
  const [profile, personal, health, guardians, consent] = await Promise.all([
    client
      .from("profiles")
      .select("is_minor, first_name, second_name, first_surname, second_surname, doc_type, doc_number")
      .eq("id", userId)
      .single(),
    client.from("personal_data").select("*").eq("profile_id", userId).maybeSingle(),
    client.from("health_data").select(HEALTH_SELECT).eq("profile_id", userId).maybeSingle(),
    client
      .from("guardians")
      .select(GUARDIAN_COLUMNS)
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
  const healthData = toHealthData(health.data);
  const primary = guardians.data?.find((g) => g.is_primary);
  const second = guardians.data?.find((g) => !g.is_primary);
  const accepted = consent.data ? { ...consent.data, full_name: text(consent.data.full_name) } : undefined;

  const values: StepValues = {
    identidad: {
      secondName: text(profile.data.second_name),
      secondSurname: text(profile.data.second_surname),
      birthDate: text(p?.birth_date),
    },
    contacto: contactValues(p),
    // Prefilled from the consent the guardian gave (ADR-0021).
    acudiente: guardianValues(primary, second, accepted),
    emergencia: emergencyValues(p),
    salud: healthValues(healthData),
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
    guardians: {
      main:
        savedGuardian(primary) ??
        (accepted ? { name: accepted.full_name, relationship: text(accepted.relationship), phone: "" } : null),
      second: savedGuardian(second),
    },
    isPreloaded: Boolean(p?.preloaded_at),
    emergencyName: p?.emergency_name ?? null,
    seen: {
      ...seenOf(p, primary ?? (accepted && { full_name: accepted.full_name, phone: null }), second),
      identidad: pick(IDENTITY_COLUMNS, p),
      salud: seenHealth(health.data),
    },
    health: healthData,
  };
}

/** One section as it is saved now. */
export async function loadSeen(client: Client, userId: string, step: DataStep): Promise<Seen> {
  return (await loadDataContext(client, userId)).seen[step];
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

/**
 * The whole guardian of an account that became a minor after accepting as an adult. When somebody
 * accepted the terms as the guardian, save_athlete_contact() writes her.
 */
async function addGuardians(client: Client, userId: string, { primary, second }: ParsedStep["acudiente"]) {
  const rows = [
    { athlete_id: userId, ...guardianColumns(primary), is_primary: true },
    ...(second ? [{ athlete_id: userId, ...guardianColumns(second), is_primary: false }] : []),
  ];
  const { error } = await client.from("guardians").insert(rows);
  if (error) fail("guardians", error);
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

/** Her birth date as it is saved: no injury can be earlier. */
export async function loadBirthDate(client: Client, userId: string): Promise<string | null> {
  const { data, error } = await client.from("personal_data").select("birth_date").eq("profile_id", userId).maybeSingle();
  if (error) fail("personal_data", error);
  return data?.birth_date ?? null;
}

/** Sections that only she writes, and the whole guardian when there is none. */
export type OwnStep = Exclude<DataStep, "contacto" | "emergencia">;

const IDENTITY_COLUMNS = ["birth_date"] as const;

const same = (a: Seen, b: Seen) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Whether the form was opened with something older than what is saved now. Sending again what was
 * already saved is not: the answer may have been lost on the way.
 */
const isOutdated = (seen: Seen, now: Seen, next: Seen) => seen !== null && !same(seen, now) && !same(next, now);

/**
 * Saves one of her own sections. `seen` is the section as the form showed it: if it was saved from
 * another screen since, nothing is written.
 */
export async function saveStep<S extends OwnStep>(
  client: Client,
  userId: string,
  step: S,
  data: ParsedStep[S],
  seen: Seen,
): Promise<"saved" | "changed"> {
  switch (step) {
    case "identidad": {
      const identity = data as ParsedStep["identidad"];
      const birthDate = { birth_date: identity.birthDate };
      const saved = { birth_date: await loadBirthDate(client, userId) };
      if (isOutdated(seen, pick(IDENTITY_COLUMNS, saved), birthDate)) return "changed";
      await fillMissingNames(client, userId, identity);
      await upsertPersonal(client, userId, { ...birthDate, preloaded_at: null });
      return "saved";
    }
    case "acudiente":
      await addGuardians(client, userId, data as ParsedStep["acudiente"]);
      return "saved";
    case "salud": {
      const health = toHealthColumns(data as ParsedStep["salud"]);
      const saved = await client.from("health_data").select(HEALTH_SELECT).eq("profile_id", userId).maybeSingle();
      if (saved.error) fail("health_data", saved.error);
      if (isOutdated(seen, seenHealth(saved.data), health)) return "changed";
      const { error } = await client
        .from("health_data")
        .upsert({ profile_id: userId, ...health }, { onConflict: "profile_id" });
      if (error) fail("health_data", error);
      return "saved";
    }
  }
  throw new Error("saveStep: unknown step");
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
