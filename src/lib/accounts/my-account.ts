import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { initialsOf } from "@/lib/photos/photo";
import { signPhotoUrl } from "@/lib/photos/store";
import type { Database } from "@/lib/supabase/database.types";
import { scopeLabel } from "@/lib/training/scope";

/*
 * Header of the athlete's "Mi cuenta" (ADR-0035) with her own client (RLS): name, what
 * she trains and her photo. Errors carry only the Postgres code.
 */

export type AthleteAccount = {
  name: string;
  initials: string;
  /** "Nivel 2 · Gimnasia artística" or "Porras", one per enrollment. */
  training: string[];
  photoUrl: string | null;
};

export async function loadAthleteAccount(
  client: SupabaseClient<Database>,
  userId: string,
): Promise<AthleteAccount> {
  const { data, error } = await client
    .from("profiles")
    .select("first_name, first_surname, personal_data(photo_path), enrollments(modality, level, disciplines(name, has_levels))")
    .eq("id", userId)
    .single();
  if (error) throw new Error(`profiles: ${error.code}`);
  return {
    name: `${data.first_name} ${data.first_surname}`,
    initials: initialsOf(data.first_name, data.first_surname),
    training: data.enrollments.map(({ modality, level, disciplines }) =>
      scopeLabel({ modality, level, discipline: disciplines.name, hasLevels: disciplines.has_levels }),
    ),
    photoUrl: await signPhotoUrl(client, data.personal_data?.photo_path ?? null),
  };
}
