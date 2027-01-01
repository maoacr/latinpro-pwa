import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { type Address, formatAddress } from "@/lib/address/address";
import { type PersonName, fullName } from "@/lib/people/full-name";
import type { Database, Json } from "@/lib/supabase/database.types";

import type { ContactChange } from "./contact-change";
import type { ParsedStep } from "./schema";

/*
 * Contact, guardians and emergency contact as the database keeps them (ADR-0022). The athlete
 * changes them in "Mi cuenta" and an admin corrects them in her record (ADR-0035, ADR-0036), so a
 * form carries the section as it was when it opened: if somebody saved it in the meantime, the
 * database writes nothing and says so.
 */

type Tables = Database["public"]["Tables"];
type PersonalRow = Tables["personal_data"]["Row"];
type GuardianRow = Tables["guardians"]["Row"];

/** A section as it is saved. Only save_athlete_contact() reads it. */
export type Seen = Json;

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

export const contactColumns = ({ phone, neighborhood, city, address }: ParsedStep["contacto"]) => ({
  phone,
  ...addressColumns(address),
  neighborhood,
  city,
});

export const emergencyColumns = ({ name, phone }: ParsedStep["emergencia"]) => ({
  emergency_name: fullName(name),
  emergency_first_name: name.firstName,
  emergency_second_name: name.secondName,
  emergency_first_surname: name.firstSurname,
  emergency_second_surname: name.secondSurname,
  emergency_phone: phone,
});

export const guardianColumns = ({ name, relationship, phone }: NonNullable<ParsedStep["acudiente"]["second"]>) => ({
  ...nameColumns(name),
  relationship,
  phone,
});

function valuesOf(change: ContactChange): Json {
  switch (change.section) {
    case "contacto":
      return "address" in change.data ? contactColumns(change.data) : { phone: change.data.phone };
    case "emergencia":
      return emergencyColumns(change.data);
    case "acudiente": {
      const { phone, second } = change.data;
      return { phone, second: second && guardianColumns(second) };
    }
  }
}

const CONTACT_COLUMNS = [
  "phone",
  "neighborhood",
  "city",
  "address",
  "address_road_type",
  "address_road_number",
  "address_road_suffix",
  "address_cross_number",
  "address_cross_suffix",
  "address_plate",
  "address_other",
  "address_place_type",
  "address_place_name",
  "address_tower",
  "address_floor",
  "address_unit",
  "address_detail",
] as const satisfies ReadonlyArray<keyof PersonalRow>;

const EMERGENCY_COLUMNS = [
  "emergency_name",
  "emergency_first_name",
  "emergency_second_name",
  "emergency_first_surname",
  "emergency_second_surname",
  "emergency_phone",
] as const satisfies ReadonlyArray<keyof PersonalRow>;

const GUARDIAN_COLUMNS = [
  "full_name",
  "first_name",
  "second_name",
  "first_surname",
  "second_surname",
  "relationship",
  "phone",
] as const satisfies ReadonlyArray<keyof GuardianRow>;

type SeenGuardian = Pick<GuardianRow, (typeof GUARDIAN_COLUMNS)[number]>;

export const pick = <K extends string>(columns: readonly K[], row: Record<K, string | null> | null): Seen =>
  Object.fromEntries(columns.map((column) => [column, row?.[column] ?? null]));

export const seenContact = (row: PersonalRow | null): Seen => pick(CONTACT_COLUMNS, row);

export const seenEmergency = (row: PersonalRow | null): Seen => pick(EMERGENCY_COLUMNS, row);

export const seenGuardians = (
  /** Without a phone when she accepted the terms and was not registered before. */
  main: { full_name: string; phone: string | null } | undefined,
  second: SeenGuardian | undefined,
): Seen => ({
  full_name: main?.full_name ?? null,
  phone: main?.phone ?? null,
  second: second ? pick(GUARDIAN_COLUMNS, second) : null,
});

const ANSWERS = ["saved", "changed", "in_progress", "not_found"] as const;
/** "guardian_change": another main guardian has to accept, so who the guardians are waits (L102). */
export type ContactAnswer = (typeof ANSWERS)[number] | "guardian_change";

/** Of the trigger guardians_wait_for_change. */
const GUARDIAN_CHANGE_WAITS = "55006";

const isAnswer = (value: string): value is ContactAnswer => (ANSWERS as readonly string[]).includes(value);

/**
 * Saves one section with the session of the athlete or of an admin; the database checks who, and
 * audits it. Errors carry only the code: the message could quote the data of a minor.
 */
export async function saveContact(
  session: SupabaseClient<Database>,
  athleteId: string,
  seen: Seen,
  change: ContactChange,
): Promise<ContactAnswer> {
  const { data, error } = await session.rpc("save_athlete_contact", {
    p_athlete_id: athleteId,
    p_section: change.section,
    p_seen: seen,
    p_values: valuesOf(change),
  });
  if (error?.code === GUARDIAN_CHANGE_WAITS) return "guardian_change";
  if (error) throw new Error(`save_athlete_contact: ${error.code}`);
  if (!isAnswer(data)) throw new Error("save_athlete_contact: unexpected answer");
  return data;
}
