import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { UUID } from "@/lib/athletes/schema";
import { groupAdmits } from "@/lib/groups/options";
import { compareSlots, type Weekday } from "@/lib/groups/week";
import { initialsOf } from "@/lib/photos/photo";
import type { Database } from "@/lib/supabase/database.types";
import type { GroupLevels, Modality, TrainingLabelSource } from "@/lib/training/scope";

import { type CoachAthlete, type CoachAthleteProfile, type EmergencyContact, hasHealthAlert } from "./athletes";

/*
 * The athletes of the signed-in coach, read with her client. The database gives a coach only
 * who is in one of her groups today with an active account (coach_teaches_athlete, L69), and
 * these queries ask for the same, so an athlete of another coach does not exist here.
 *
 * Health data of minors: errors carry only the table and the code, nothing is cached, and the
 * columns are named one by one so the document number, which is the password, never comes.
 */

type Client = SupabaseClient<Database>;

type GroupRow = GroupLevels & { discipline_id: string };
type EnrollmentRow = {
  id: string;
  discipline_id: string;
  modality: Modality;
  level: number | null;
  disciplines: { name: string; has_levels: boolean } | null;
};

const ENROLLMENTS = "enrollments(id, discipline_id, modality, level, disciplines(name, has_levels))";

/**
 * What she trains in those groups: her own level, since a group can have several (L84). After
 * a change to a level that the group does not take, still that level and not another one.
 */
function trainingIn(groups: readonly GroupRow[], enrollments: readonly EnrollmentRow[]): TrainingLabelSource[] {
  const trained = groups.flatMap((group) => {
    const sameDiscipline = enrollments.filter((row) => row.discipline_id === group.discipline_id);
    const admitted = sameDiscipline.filter((row) =>
      groupAdmits({ ...group, disciplineId: group.discipline_id }, { ...row, disciplineId: row.discipline_id }),
    );
    return admitted.length ? admitted : sameDiscipline;
  });
  return enrollments
    .filter((row) => trained.includes(row))
    .map(({ modality, level, disciplines }) => ({
      discipline: disciplines?.name ?? "",
      hasLevels: disciplines?.has_levels ?? true,
      modality,
      level,
    }));
}

function toEmergency(
  data: { emergency_name: string | null; emergency_phone: string | null } | null,
): EmergencyContact | null {
  return data?.emergency_phone ? { name: data.emergency_name ?? "", phone: data.emergency_phone } : null;
}

const fullName = (profile: { first_name: string; first_surname: string }) =>
  `${profile.first_name} ${profile.first_surname}`;

/** `today`: "YYYY-MM-DD" in Bogotá. In order of name; an athlete in two of her groups is once. */
export async function listCoachAthletes(client: Client, coachId: string, today: string): Promise<CoachAthlete[]> {
  const { data, error } = await client
    .from("athlete_group_memberships")
    .select(
      `groups!inner(discipline_id, levels, recreational), profiles!athlete_group_memberships_athlete_id_fkey!inner(id, first_name, first_surname, ${ENROLLMENTS}, personal_data(emergency_name, emergency_phone), health_data(allergies, conditions, medications))`,
    )
    .eq("groups.coach_id", coachId)
    .eq("profiles.status", "active")
    .lte("from_date", today)
    .or(`to_date.is.null,to_date.gte.${today}`);
  if (error) throw new Error(`athlete_group_memberships: ${error.code}`);

  const rows = data ?? [];
  const profiles = new Map(rows.map((row) => [row.profiles.id, row.profiles]));
  return [...profiles.values()]
    .map((profile) => ({
      id: profile.id,
      name: fullName(profile),
      training: trainingIn(
        rows.filter((row) => row.profiles.id === profile.id).map(({ groups }) => groups),
        profile.enrollments,
      ),
      emergency: toEmergency(profile.personal_data),
      hasHealthAlert: profile.health_data !== null && hasHealthAlert(profile.health_data),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
}

/** Null when she is not an athlete of this coach today, whether she exists or not. */
export async function getCoachAthlete(
  client: Client,
  { athleteId, coachId, today }: { athleteId: string; coachId: string; today: string },
): Promise<CoachAthleteProfile | null> {
  if (!UUID.test(athleteId)) return null;
  const { data, error } = await client
    .from("athlete_group_memberships")
    .select(
      `groups!inner(id, name, discipline_id, levels, recreational, schedules(weekday, starts_at, ends_at)), profiles!athlete_group_memberships_athlete_id_fkey!inner(id, first_name, first_surname, ${ENROLLMENTS}, personal_data(phone, address, neighborhood, city, emergency_name, emergency_phone), health_data(allergies, conditions, medications, eps, blood_type))`,
    )
    .eq("athlete_id", athleteId)
    .eq("groups.coach_id", coachId)
    .eq("profiles.status", "active")
    .lte("from_date", today)
    .or(`to_date.is.null,to_date.gte.${today}`);
  if (error) throw new Error(`athlete_group_memberships: ${error.code}`);
  if (!data?.length) return null;

  const { profiles: profile } = data[0];
  const { personal_data: personal, health_data: health } = profile;
  return {
    id: profile.id,
    name: fullName(profile),
    initials: initialsOf(profile.first_name, profile.first_surname),
    emergency: toEmergency(personal),
    hasHealthAlert: health !== null && hasHealthAlert(health),
    training: trainingIn(data.map(({ groups }) => groups), profile.enrollments),
    groups: data
      .map(({ groups: group }) => ({
        id: group.id,
        name: group.name,
        slots: group.schedules
          .map((slot) => ({
            weekday: slot.weekday as Weekday,
            startsAt: slot.starts_at.slice(0, 5),
            endsAt: slot.ends_at.slice(0, 5),
          }))
          .sort(compareSlots),
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "es")),
    contact: {
      phone: personal?.phone ?? null,
      address: personal?.address ?? null,
      neighborhood: personal?.neighborhood ?? null,
      city: personal?.city ?? null,
    },
    health: {
      allergies: health?.allergies ?? null,
      conditions: health?.conditions ?? null,
      medications: health?.medications ?? null,
      eps: health?.eps ?? null,
      bloodType: health?.blood_type ?? null,
    },
  };
}
