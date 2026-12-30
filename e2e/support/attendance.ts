import type { SupabaseClient } from "@supabase/supabase-js";

import type { TestAccount } from "./local-supabase";

/*
 * Attendance suite on the LOCAL Supabase stack (see local-supabase.ts): groups with a
 * class today and the attendance the database holds for them.
 */

/** Today in Bogotá as YYYY-MM-DD, the day of the classes of this suite. */
export function bogotaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}

export type TestClass = { groupId: string; name: string; startsAt: string; key: string };

/** A level 5 group of `coach` with a class today and these athletes, members since January. */
export async function createClassToday(
  client: SupabaseClient,
  spec: { name: string; coach: TestAccount; athletes: readonly TestAccount[]; startsAt: string; endsAt: string },
): Promise<TestClass> {
  const discipline = await client.from("disciplines").select("id").eq("name", "Gimnasia artística").single();
  if (discipline.error) throw new Error(`disciplines: ${discipline.error.message}`);
  const group = await client
    .from("groups")
    .insert({
      name: spec.name,
      discipline_id: discipline.data.id,
      modality: "competitive",
      level: 5,
      coach_id: spec.coach.id,
    })
    .select("id")
    .single();
  if (group.error) throw new Error(`groups: ${group.error.message}`);
  const groupId = group.data.id as string;
  const date = bogotaToday();
  const slot = await client.from("schedules").insert({
    group_id: groupId,
    weekday: new Date(`${date}T00:00:00Z`).getUTCDay() || 7,
    starts_at: spec.startsAt,
    ends_at: spec.endsAt,
  });
  if (slot.error) throw new Error(`schedules: ${slot.error.message}`);
  const members = await client
    .from("athlete_group_memberships")
    .insert(spec.athletes.map(({ id }) => ({ athlete_id: id, group_id: groupId, from_date: "2026-01-01" })));
  if (members.error) throw new Error(`athlete_group_memberships: ${members.error.message}`);
  return {
    groupId,
    name: spec.name,
    startsAt: spec.startsAt,
    key: `${groupId}_${date}_${spec.startsAt.replace(":", "")}`,
  };
}

/** Status of each athlete of a group in the database, by athlete id. */
export async function storedAttendance(client: SupabaseClient, groupId: string): Promise<Record<string, string>> {
  const { data, error } = await client.from("attendance").select("athlete_id, status").eq("group_id", groupId);
  if (error) throw new Error(`attendance: ${error.message}`);
  return Object.fromEntries((data ?? []).map((row) => [row.athlete_id as string, row.status as string]));
}

/** Gives a test account a name of its own, to tell athletes apart in a list. */
export async function rename(client: SupabaseClient, account: TestAccount, firstName: string, firstSurname: string) {
  const { error } = await client
    .from("profiles")
    .update({ first_name: firstName, first_surname: firstSurname })
    .eq("id", account.id);
  if (error) throw new Error(`profiles: ${error.message}`);
}
