import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { DocType } from "@/lib/accounts/doc-types";
import type { Database } from "@/lib/supabase/database.types";
import type { Modality } from "@/lib/training/scope";

import type { AthleteStatus } from "./filters";
import { bogotaToday, currentEntry, isScheduled, newestFirst, registrationDate } from "./level-history";
import { UUID } from "./schema";
import type { StatusReasonKind } from "./status-reasons";

/*
 * Admin athlete profile read (S8) with the signed-in admin's client: RLS lets an
 * active admin read every profile, enrollment, discipline and level history entry
 * (S2, S6, S10). Only athletes have a profile here; anything else is "not found".
 *
 * Each enrollment shows its current level: the latest history entry effective on or
 * before today (S10); later entries are scheduled ("Programado").
 *
 * `status_reason_kind` and `enrollment_level_history` are not in the generated
 * Database types yet: the query uses the untyped client and the row types below.
 */

type Client = SupabaseClient<Database>;

type EnrollmentRow = {
  id: string;
  discipline_id: string;
  modality: Modality;
  level: number | null;
  created_at: string;
  disciplines: { name: string; has_levels: boolean } | null;
};

type ProfileRow = {
  id: string;
  username: string;
  first_name: string;
  second_name: string | null;
  first_surname: string;
  second_surname: string | null;
  doc_type: DocType;
  doc_number: string;
  is_minor: boolean;
  status: AthleteStatus;
  status_reason: string | null;
  status_reason_kind: StatusReasonKind | null;
  created_at: string;
  enrollments: EnrollmentRow[];
  personal_data: { photo_path: string | null } | null;
};

type HistoryRow = {
  id: string;
  enrollment_id: string;
  modality: Modality;
  level: number | null;
  effective_from: string;
  created_at: string;
  author: { first_name: string; first_surname: string } | null;
};

/** One "Historial de nivel" row: date, modality, level and who recorded it. */
export type LevelHistoryEntry = {
  id: string;
  enrollmentId: string;
  discipline: string;
  hasLevels: boolean;
  modality: Modality;
  level: number | null;
  effectiveFrom: string;
  /** Admin who recorded it; null for the initial entry of the enrollment. */
  author: string | null;
  /** Effective after today: a scheduled change. */
  scheduled: boolean;
};

export type ProfileEnrollment = {
  id: string;
  disciplineId: string;
  discipline: string;
  hasLevels: boolean;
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
  statusReasonKind: StatusReasonKind | null;
  /** Registration date (Bogotá, YYYY-MM-DD): "Aplica desde" is never earlier (S11). */
  registeredOn: string;
  /** File of her photo in the private bucket, or null. */
  photoPath: string | null;
  enrollments: ProfileEnrollment[];
  /** Every enrollment's history, newest first. */
  levelHistory: LevelHistoryEntry[];
};

/** By athlete and not by enrollment, so it does not wait for the profile. */
async function readHistory(client: SupabaseClient, athleteId: string): Promise<HistoryRow[]> {
  const { data, error } = await client
    .from("enrollment_level_history")
    .select("id, enrollment_id, modality, level, effective_from, created_at, author:profiles(first_name, first_surname), enrollments!inner(athlete_id)")
    .eq("enrollments.athlete_id", athleteId);
  if (error) throw new Error(`enrollment_level_history: ${error.message}`);
  return (data ?? []) as unknown as HistoryRow[];
}

export async function getAthleteProfile(
  client: Client,
  id: string,
  today: string = bogotaToday(),
): Promise<AthleteProfile | null> {
  if (!UUID.test(id)) return null;
  const db = client as unknown as SupabaseClient;
  const [{ data, error }, historyRows] = await Promise.all([
    db
      .from("profiles")
      .select(
        "id, username, first_name, second_name, first_surname, second_surname, doc_type, doc_number, is_minor, status, status_reason, status_reason_kind, created_at, enrollments(id, discipline_id, modality, level, created_at, disciplines(name, has_levels)), personal_data(photo_path)",
      )
      .eq("id", id)
      .eq("role", "athlete")
      .maybeSingle(),
    readHistory(db, id),
  ]);
  if (error) throw new Error(`profiles: ${error.message}`);
  if (!data) return null;
  const row = data as unknown as ProfileRow;

  const enrollmentRows = [...row.enrollments].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const disciplines = new Map(
    enrollmentRows.map((e) => [
      e.id,
      { discipline: e.disciplines?.name ?? "", hasLevels: e.disciplines?.has_levels ?? true },
    ]),
  );
  const disciplineOf = (enrollmentId: string) => disciplines.get(enrollmentId) ?? { discipline: "", hasLevels: true };
  const history = historyRows.map((entry) => ({
    ...entry,
    effectiveFrom: entry.effective_from,
    createdAt: entry.created_at,
  }));

  return {
    id: row.id,
    username: row.username,
    firstName: row.first_name,
    secondName: row.second_name,
    firstSurname: row.first_surname,
    secondSurname: row.second_surname,
    docType: row.doc_type,
    docNumber: row.doc_number,
    isMinor: row.is_minor,
    status: row.status,
    statusReason: row.status_reason,
    statusReasonKind: row.status_reason_kind,
    registeredOn: registrationDate(row.created_at),
    photoPath: row.personal_data?.photo_path ?? null,
    enrollments: enrollmentRows.map((enrollment) => {
      const current = currentEntry(
        history.filter((entry) => entry.enrollment_id === enrollment.id),
        today,
      );
      return {
        id: enrollment.id,
        disciplineId: enrollment.discipline_id,
        ...disciplineOf(enrollment.id),
        modality: current?.modality ?? enrollment.modality,
        level: current ? current.level : enrollment.level,
      };
    }),
    levelHistory: newestFirst(history).map((entry) => ({
      id: entry.id,
      enrollmentId: entry.enrollment_id,
      ...disciplineOf(entry.enrollment_id),
      modality: entry.modality,
      level: entry.level,
      effectiveFrom: entry.effective_from,
      author: entry.author ? `${entry.author.first_name} ${entry.author.first_surname}` : null,
      scheduled: isScheduled(entry, today),
    })),
  };
}

/** "Sofía Ramírez": first name + first surname, as in the list and the design. */
export function athleteDisplayName(profile: Pick<AthleteProfile, "firstName" | "firstSurname">) {
  return `${profile.firstName} ${profile.firstSurname}`;
}
