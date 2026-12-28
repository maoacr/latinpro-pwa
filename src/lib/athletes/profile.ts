import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import type { AthleteStatus } from "./filters";
import { type DocType, type Modality, UUID } from "./schema";

/*
 * Admin athlete profile read (S8) with the signed-in admin's client: RLS lets an
 * active admin read every profile, enrollment and discipline (S2, S6). Only athletes
 * have a profile here; anything else is "not found".
 */

type Client = SupabaseClient<Database>;

export type ProfileEnrollment = {
  id: string;
  disciplineId: string;
  discipline: string;
  modality: Modality;
  level: number | null;
};

export type AthleteProfile = {
  id: string;
  username: string;
  firstName: string;
  secondName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  docType: DocType;
  docNumber: string;
  isMinor: boolean;
  status: AthleteStatus;
  statusReason: string | null;
  enrollments: ProfileEnrollment[];
};

export async function getAthleteProfile(client: Client, id: string): Promise<AthleteProfile | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await client
    .from("profiles")
    .select(
      "id, username, first_name, second_name, first_surname, second_surname, doc_type, doc_number, is_minor, status, status_reason, enrollments(id, discipline_id, modality, level, created_at, disciplines(name))",
    )
    .eq("id", id)
    .eq("role", "athlete")
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.message}`);
  if (!data) return null;

  return {
    id: data.id,
    username: data.username,
    firstName: data.first_name,
    secondName: data.second_name,
    firstSurname: data.first_surname,
    secondSurname: data.second_surname,
    docType: data.doc_type,
    docNumber: data.doc_number,
    isMinor: data.is_minor,
    status: data.status,
    statusReason: data.status_reason,
    enrollments: [...data.enrollments]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((enrollment) => ({
        id: enrollment.id,
        disciplineId: enrollment.discipline_id,
        discipline: enrollment.disciplines?.name ?? "",
        modality: enrollment.modality,
        level: enrollment.level,
      })),
  };
}

/** "Sofía Ramírez": first name + first surname, as in the list and the design. */
export function athleteDisplayName(profile: Pick<AthleteProfile, "firstName" | "firstSurname">) {
  return `${profile.firstName} ${profile.firstSurname}`;
}
