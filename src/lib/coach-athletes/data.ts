import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { UUID } from "@/lib/athletes/schema";
import { compareSlots, type Weekday } from "@/lib/groups/week";
import { initialsOf } from "@/lib/photos/photo";
import type { Database } from "@/lib/supabase/database.types";
import type { Modality, TrainingLabelSource } from "@/lib/training/scope";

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

type GroupRow = {
  name: string;
  modality: Modality;
  level: number | null;
  disciplines: { name: string; has_levels: boolean } | null;
};

const toTraining = (group: GroupRow): TrainingLabelSource => ({
  discipline: group.disciplines?.name ?? "",
  hasLevels: group.disciplines?.has_levels ?? true,
  modality: group.modality,
  level: group.level,
});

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
      "groups!inner(name, modality, level, disciplines(name, has_levels)), profiles!athlete_group_memberships_athlete_id_fkey!inner(id, first_name, first_surname, personal_data(emergency_name, emergency_phone), health_data(allergies, conditions, medications))",
    )
    .eq("groups.coach_id", coachId)
    .eq("profiles.status", "active")
    .lte("from_date", today)
    .or(`to_date.is.null,to_date.gte.${today}`);
  if (error) throw new Error(`athlete_group_memberships: ${error.code}`);

  const athletes = new Map<string, CoachAthlete>();
  for (const { groups, profiles } of data ?? []) {
    const known = athletes.get(profiles.id);
    if (known) {
      known.training.push(toTraining(groups));
      continue;
    }
    athletes.set(profiles.id, {
      id: profiles.id,
      name: fullName(profiles),
      training: [toTraining(groups)],
      emergency: toEmergency(profiles.personal_data),
      hasHealthAlert: profiles.health_data !== null && hasHealthAlert(profiles.health_data),
    });
  }
  return [...athletes.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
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
      "groups!inner(id, name, modality, level, disciplines(name, has_levels), schedules(weekday, starts_at, ends_at)), profiles!athlete_group_memberships_athlete_id_fkey!inner(id, first_name, first_surname, personal_data(phone, address, neighborhood, city, emergency_name, emergency_phone), health_data(allergies, conditions, medications, eps, blood_type))",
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
    groups: data
      .map(({ groups: group }) => ({
        ...toTraining(group),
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
