import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

/*
 * Reads of the admin coach screens with the signed-in admin's client: RLS lets an
 * active admin read every profile and group.
 */

type Client = SupabaseClient<Database>;

export type CoachStatus = Database["public"]["Enums"]["account_status"];

export type CoachListItem = {
  id: string;
  name: string;
  status: CoachStatus;
  /** Disciplines of the groups she coaches, without repeats. */
  disciplines: string[];
  groupCount: number;
};

const byName = (a: CoachListItem, b: CoachListItem) => a.name.localeCompare(b.name, "es");
const inactiveLast = (coach: CoachListItem) => (coach.status === "active" ? 0 : 1);

/** Every coach, active ones first, then by name. */
export async function listCoaches(client: Client): Promise<CoachListItem[]> {
  const { data, error } = await client
    .from("profiles")
    .select("id, first_name, first_surname, status, groups(id, disciplines(name))")
    .eq("role", "coach");
  if (error) throw new Error(`profiles: ${error.message}`);

  return (data ?? [])
    .map((row) => ({
      id: row.id,
      name: `${row.first_name} ${row.first_surname}`,
      status: row.status,
      disciplines: [
        ...new Set(row.groups.flatMap((group) => group.disciplines?.name ?? [])),
      ].sort((a, b) => a.localeCompare(b, "es")),
      groupCount: row.groups.length,
    }))
    .sort((a, b) => inactiveLast(a) - inactiveLast(b) || byName(a, b));
}
