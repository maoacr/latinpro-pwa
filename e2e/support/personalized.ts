import type { SupabaseClient } from "@supabase/supabase-js";

import type { TestAccount } from "./local-supabase";

/*
 * Personalized classes on the LOCAL Supabase stack (see local-supabase.ts): the hours of a
 * coach, the credits of an athlete and the classes the database holds (ADR-0038).
 */

/** Hours of a coach every day of the week, written as an admin would. */
export async function setCoachHours(client: SupabaseClient, coach: TestAccount, startsAt: string, endsAt: string) {
  const { error } = await client
    .from("weekly_hours")
    .insert([1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ coach_id: coach.id, weekday, starts_at: startsAt, ends_at: endsAt })));
  if (error) throw new Error(`weekly_hours: ${error.message}`);
}

/** Credits of a month (YYYY-MM-01), as a confirmed payment gives them. */
export async function giveCredits(client: SupabaseClient, athlete: TestAccount, period: string, quantity: number) {
  const { error } = await client
    .from("personalized_credit_entries")
    .insert({ athlete_id: athlete.id, period, kind: "purchased", quantity });
  if (error) throw new Error(`personalized_credit_entries: ${error.message}`);
}

export type StoredClass = {
  id: string;
  class_date: string;
  starts_at: string;
  status: string;
  attendance: string | null;
  cancel_reason: string | null;
};

export async function storedClasses(client: SupabaseClient, athlete: TestAccount): Promise<StoredClass[]> {
  const { data, error } = await client
    .from("personalized_classes")
    .select("id, class_date, starts_at, status, attendance, cancel_reason")
    .eq("athlete_id", athlete.id)
    .order("created_at", { ascending: true });
  if (error) throw new Error(`personalized_classes: ${error.message}`);
  return data as StoredClass[];
}

/** A coach with classes cannot be deleted: these go first. */
export async function deleteClasses(client: SupabaseClient, coach: TestAccount) {
  const { error } = await client.from("personalized_classes").delete().eq("coach_id", coach.id);
  if (error) throw new Error(`personalized_classes: ${error.message}`);
}
