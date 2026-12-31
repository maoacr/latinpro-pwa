import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { PersonName } from "@/lib/people/full-name";
import { initialsOf } from "@/lib/photos/photo";
import { signPhotoUrl } from "@/lib/photos/store";
import type { Database } from "@/lib/supabase/database.types";
import { scopeLabel } from "@/lib/training/scope";

import type { DocType } from "./doc-types";

/*
 * What "Mi cuenta" shows of whoever is signed in, for the three roles (ADR-0035), read with her
 * own client (RLS). The data of an athlete by sections comes from lib/onboarding/personal-data.
 * Errors carry only the Postgres code.
 */

export type Account = {
  names: PersonName;
  initials: string;
  photoUrl: string | null;
  username: string;
  docType: DocType;
  docNumber: string;
  phone: string | null;
  /** "Nivel 2 · Gimnasia artística" or "Porras", one per enrollment; only athletes have it. */
  training: string[];
  /** Disciplines of the groups she leads, in order; only coaches have them. */
  leads: string[];
};

export async function loadAccount(client: SupabaseClient<Database>, userId: string): Promise<Account> {
  const { data, error } = await client
    .from("profiles")
    .select(
      "username, first_name, second_name, first_surname, second_surname, doc_type, doc_number, personal_data(photo_path, phone), enrollments(modality, level, disciplines(name, has_levels)), groups!groups_coach_id_fkey(disciplines(name))",
    )
    .eq("id", userId)
    .single();
  if (error) throw new Error(`profiles: ${error.code}`);
  return {
    names: {
      firstName: data.first_name,
      secondName: data.second_name,
      firstSurname: data.first_surname,
      secondSurname: data.second_surname,
    },
    initials: initialsOf(data.first_name, data.first_surname),
    photoUrl: await signPhotoUrl(client, data.personal_data?.photo_path ?? null),
    username: data.username,
    docType: data.doc_type,
    docNumber: data.doc_number,
    phone: data.personal_data?.phone ?? null,
    training: data.enrollments.map(({ modality, level, disciplines }) =>
      scopeLabel({ modality, level, discipline: disciplines.name, hasLevels: disciplines.has_levels }),
    ),
    leads: [...new Set(data.groups.map(({ disciplines }) => disciplines.name))].sort((a, b) => a.localeCompare(b, "es")),
  };
}
