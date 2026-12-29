import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { callerIsActiveAdmin } from "@/lib/accounts/provision-account";
import { disciplinesAreActive } from "@/lib/athletes/create-athlete";
import { type Modality, UUID } from "@/lib/athletes/schema";
import type { Database } from "@/lib/supabase/database.types";

import type { DeleteGroupResult, GroupInput } from "./schema";
import { type Slot, type Weekday, compareSlots } from "./week";

/*
 * Groups and their weekly slots (G2; ADR-0010, ADR-0036), read and written with the
 * signed-in admin's client: RLS lets an active admin read and write them and the audit
 * triggers record the changes. The RPC `save_group` writes a group and its slots in one
 * transaction.
 */

type Client = SupabaseClient<Database>;

export type Group = {
  id: string;
  name: string;
  disciplineId: string;
  discipline: string;
  modality: Modality;
  level: number | null;
  coachId: string;
  coachName: string;
  /** In chronological order. */
  slots: Slot[];
};

export type CoachOption = { id: string; name: string };

const COLUMNS =
  "id, name, discipline_id, modality, level, coach_id, disciplines(name), profiles(first_name, first_surname), schedules(weekday, starts_at, ends_at)";

type Row = {
  id: string;
  name: string;
  discipline_id: string;
  modality: Modality;
  level: number | null;
  coach_id: string;
  disciplines: { name: string } | null;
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
    modality: row.modality,
    level: row.level,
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
 * Active athletes who see this group's classes: the ones enrolled in its discipline,
 * modality and level, which is how the database relates athletes and groups (ADR-0010).
 */
export async function countGroupAthletes(
  client: Client,
  group: Pick<Group, "disciplineId" | "modality" | "level">,
): Promise<number> {
  const query = client
    .from("enrollments")
    .select("id, profiles!inner(status)", { count: "exact", head: true })
    .eq("discipline_id", group.disciplineId)
    .eq("modality", group.modality)
    .eq("profiles.status", "active");
  const { count, error } = await (group.level === null
    ? query.is("level", null)
    : query.eq("level", group.level));
  if (error) throw new Error(`enrollments: ${error.message}`);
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

export type SaveGroupResult = {
  status: "saved" | "discipline-inactive" | "coach-inactive" | "not-found" | "forbidden" | "error";
};

/** Creates a group, or updates `id` when given, with its weekly slots. */
export async function saveGroup(
  client: Client,
  { id, input }: { id: string | null; input: GroupInput },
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

    const { error } = await client.rpc("save_group", {
      p_name: input.name,
      p_discipline_id: input.disciplineId,
      p_modality: input.modality,
      p_coach_id: input.coachId,
      p_slots: input.slots.map((slot) => ({
        weekday: slot.weekday,
        starts_at: slot.startsAt,
        ends_at: slot.endsAt,
      })),
      p_level: input.level ?? undefined,
      p_group_id: id ?? undefined,
    });
    if (!error) return { status: "saved" };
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
