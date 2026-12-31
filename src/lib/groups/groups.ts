import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { callerIsActiveAdmin } from "@/lib/accounts/provision-account";
import { disciplinesAreActive } from "@/lib/athletes/create-athlete";
import { UUID } from "@/lib/athletes/schema";
import { toChangeResult } from "@/lib/hours/data";
import type { Affected, Confirmation } from "@/lib/hours/hours";
import type { Database } from "@/lib/supabase/database.types";
import { type GroupLabelSource, MODALITIES } from "@/lib/training/scope";

import type { DeleteGroupResult, GroupInput, LevelInUse } from "./schema";
import { type Slot, type Weekday, compareSlots } from "./week";

/*
 * Groups and their weekly slots (G2; ADR-0010, ADR-0036), read and written with the
 * signed-in admin's client: RLS lets an active admin read and write them and the audit
 * triggers record the changes. The RPC `save_group` writes a group and its slots in one
 * transaction.
 */

type Client = SupabaseClient<Database>;

export type Group = GroupLabelSource & {
  id: string;
  name: string;
  disciplineId: string;
  coachId: string;
  coachName: string;
  /** In chronological order. */
  slots: Slot[];
};

export type CoachOption = { id: string; name: string };

const COLUMNS =
  "id, name, discipline_id, levels, recreational, coach_id, disciplines(name, has_levels), profiles(first_name, first_surname), schedules(weekday, starts_at, ends_at)";

type Row = {
  id: string;
  name: string;
  discipline_id: string;
  levels: number[];
  recreational: boolean;
  coach_id: string;
  disciplines: { name: string; has_levels: boolean } | null;
  profiles: { first_name: string; first_surname: string } | null;
  schedules: Array<{ weekday: number; starts_at: string; ends_at: string }>;
};

const fullName = (profile: { first_name: string; first_surname: string }) =>
  `${profile.first_name} ${profile.first_surname}`;

function toGroup(row: Row): Group {
  return {
    id: row.id,
    name: row.name,
    disciplineId: row.discipline_id,
    discipline: row.disciplines?.name ?? "",
    hasLevels: row.disciplines?.has_levels ?? true,
    levels: row.levels,
    recreational: row.recreational,
    coachId: row.coach_id,
    coachName: row.profiles ? fullName(row.profiles) : "",
    slots: row.schedules
      .map((slot) => ({
        weekday: slot.weekday as Weekday,
        startsAt: slot.starts_at.slice(0, 5),
        endsAt: slot.ends_at.slice(0, 5),
      }))
      .sort(compareSlots),
  };
}

export async function listGroups(client: Client): Promise<Group[]> {
  const { data, error } = await client.from("groups").select(COLUMNS).order("name", { ascending: true });
  if (error) throw new Error(`groups: ${error.message}`);
  return (data ?? []).map(toGroup);
}

/** A group with how many active athletes it has today. */
export type ScheduleGroup = Group & { athletes: number };

/**
 * The groups of the schedule. RLS gives the admin every group and a coach only her own;
 * `coachId` asks for one coach's groups explicitly.
 */
export async function listSchedule(client: Client, { coachId }: { coachId?: string } = {}): Promise<ScheduleGroup[]> {
  let query = client
    .from("groups")
    .select(
      `${COLUMNS}, members:athlete_group_memberships(count, profiles!athlete_group_memberships_athlete_id_fkey!inner())`,
    )
    .is("members.to_date", null)
    .eq("members.profiles.status", "active")
    .order("name", { ascending: true });
  if (coachId) query = query.eq("coach_id", coachId);
  const { data, error } = await query;
  if (error) throw new Error(`groups: ${error.message}`);
  return (data ?? []).map((row) => ({ ...toGroup(row), athletes: row.members[0]?.count ?? 0 }));
}

export async function getGroup(client: Client, id: string): Promise<Group | null> {
  // An id that is not a uuid is a wrong address, not a database error: the screen shows
  // the designed 404.
  if (!UUID.test(id)) return null;
  const { data, error } = await client.from("groups").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(`groups: ${error.message}`);
  return data ? toGroup(data) : null;
}

/** Coaches a group can be assigned to: only active ones (trigger groups_check_coach). */
export async function listActiveCoaches(client: Client): Promise<CoachOption[]> {
  const { data, error } = await client
    .from("profiles")
    .select("id, first_name, first_surname")
    .eq("role", "coach")
    .eq("status", "active")
    .order("first_name", { ascending: true })
    .order("first_surname", { ascending: true });
  if (error) throw new Error(`profiles: ${error.message}`);
  return (data ?? []).map((row) => ({ id: row.id, name: fullName(row) }));
}

/**
 * Groups an athlete is in today, the newest first: each of her enrollments trains in one, and
 * one can take several (ADR-0037 L59, L84). RLS shows an athlete only the groups that admit
 * her enrollments: after a level change the membership can outlive that, and its group comes
 * back null until the admin moves her.
 */
export async function listAthleteGroups(client: Client, athleteId: string): Promise<Group[]> {
  const { data, error } = await client
    .from("athlete_group_memberships")
    .select(`groups(${COLUMNS})`)
    .eq("athlete_id", athleteId)
    .is("to_date", null)
    .order("from_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(`athlete_group_memberships: ${error.message}`);
  return (data ?? [])
    .map((row) => row.groups as Row | null)
    .filter((group) => group !== null)
    .map(toGroup);
}

/**
 * Who teaches each group of the signed-in athlete, by group. She cannot read the profile of
 * her coach, so listAthleteGroups leaves the name empty for her: the database gives only it.
 */
export async function loadMyCoachNames(client: Client): Promise<Map<string, string>> {
  const { data, error } = await client.rpc("my_group_coaches");
  if (error) throw new Error(`my_group_coaches: ${error.code}`);
  return new Map(data.map(({ group_id, coach_name }) => [group_id, coach_name]));
}

/** Active athletes who are in the group today. */
export async function countGroupAthletes(client: Client, groupId: string): Promise<number> {
  const { count, error } = await client
    .from("athlete_group_memberships")
    .select("id, profiles!athlete_group_memberships_athlete_id_fkey!inner(status)", { count: "exact", head: true })
    .eq("group_id", groupId)
    .is("to_date", null)
    .eq("profiles.status", "active");
  if (error) throw new Error(`athlete_group_memberships: ${error.message}`);
  return count ?? 0;
}

async function coachIsActive(client: Client, id: string): Promise<boolean> {
  const { count, error } = await client
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("id", id)
    .eq("role", "coach")
    .eq("status", "active");
  if (error) throw new Error(`profiles: ${error.message}`);
  return (count ?? 0) > 0;
}

export type SaveGroupResult =
  | { status: "saved" | "discipline-inactive" | "coach-inactive" | "not-found" | "forbidden" | "error" }
  /** Weekdays whose hours do not fit in the ones of the academy (ADR-0010). */
  | { status: "outside-hours"; weekdays: number[] }
  /** Levels taken away that still have active athletes in the group (L84). */
  | { status: "level-in-use"; levels: LevelInUse[] }
  /** Booked personalized classes it would take the hour from (ADR-0038). */
  | { status: "confirm"; affected: Affected };

const outsideHoursSchema = z.object({ status: z.literal("outside_hours"), weekdays: z.array(z.number()) });
const levelInUseSchema = z.object({
  status: z.literal("level_in_use"),
  levels: z.array(z.object({ modality: z.enum(MODALITIES), level: z.number().nullable(), athletes: z.number() })),
});

/** Creates a group, or updates `id` when given, with its weekly slots. */
export async function saveGroup(
  client: Client,
  { id, input, confirmation = null }: { id: string | null; input: GroupInput; confirmation?: Confirmation | null },
): Promise<SaveGroupResult> {
  if (id !== null && !UUID.test(id)) return { status: "not-found" };
  try {
    if (!(await callerIsActiveAdmin(client))) return { status: "forbidden" };

    const [disciplineActive, coachActive] = await Promise.all([
      disciplinesAreActive(client, [input.disciplineId]),
      coachIsActive(client, input.coachId),
    ]);
    if (!disciplineActive) return { status: "discipline-inactive" };
    if (!coachActive) return { status: "coach-inactive" };

    const { data, error } = await client.rpc("save_group", {
      p_name: input.name,
      p_discipline_id: input.disciplineId,
      p_coach_id: input.coachId,
      p_slots: input.slots.map((slot) => ({
        weekday: slot.weekday,
        starts_at: slot.startsAt,
        ends_at: slot.endsAt,
      })),
      p_levels: input.levels,
      p_recreational: input.recreational,
      p_group_id: id ?? undefined,
      p_confirmed: confirmation?.classIds,
    });
    if (!error) {
      const outside = outsideHoursSchema.safeParse(data);
      if (outside.success) return { status: "outside-hours", weekdays: outside.data.weekdays };
      const inUse = levelInUseSchema.safeParse(data);
      if (inUse.success) return { status: "level-in-use", levels: inUse.data.levels };
      const result = toChangeResult("save_group", { data, error });
      return result.status === "error" ? { status: "error" } : result;
    }
    if (error.code === "P0002") return { status: "not-found" };
    if (error.code === "42501") return { status: "forbidden" };
    console.error(`saveGroup: save_group [${error.code}]: ${error.message}`);
  } catch (error) {
    console.error(`saveGroup: ${error instanceof Error ? error.message : String(error)}`);
  }
  return { status: "error" };
}

/** Deletes a group; its slots and memberships go with it, its charges stay. */
export async function deleteGroup(client: Client, id: string): Promise<DeleteGroupResult> {
  if (!UUID.test(id)) return { status: "not-found" };
  try {
    if (!(await callerIsActiveAdmin(client))) return { status: "forbidden" };
    const { data, error } = await client.from("groups").delete().eq("id", id).select("id").maybeSingle();
    if (!error) return { status: data ? "deleted" : "not-found" };
    console.error(`deleteGroup: groups [${error.code}]: ${error.message}`);
  } catch (error) {
    console.error(`deleteGroup: ${error instanceof Error ? error.message : String(error)}`);
  }
  return { status: "error" };
}
