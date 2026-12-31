import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { ImageAnswer } from "@/lib/image-use/answer";
import { loadImageAnswers } from "@/lib/image-use/data";
import { initialsOf } from "@/lib/photos/photo";
import { signPhotoUrls } from "@/lib/photos/store";
import type { Database } from "@/lib/supabase/database.types";
import type { DisciplineOption, TrainingLabelSource } from "@/lib/training/scope";

import { type AthleteFilters, searchTerms } from "./filters";

/*
 * Reads for the admin athlete screens with the signed-in admin's client: RLS lets an
 * active admin read every profile, enrollment and discipline (S2, S6).
 */

type Client = SupabaseClient<Database>;

export type AthleteListEnrollment = TrainingLabelSource;

export type AthleteListItem = {
  id: string;
  username: string;
  name: string;
  enrollments: AthleteListEnrollment[];
  initials: string;
  /** Short-lived link to her photo, or null. */
  photoUrl: string | null;
  /** Permission to publish her photos and videos, when the list is filtered by it. */
  imageAnswer: ImageAnswer | null;
};

/** Lowercase without accents, keeping digits: how usernames are stored (ADR-0006). */
function fold(term: string) {
  return term
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ñ/g, "n");
}

export async function listAthletes(
  client: Client,
  filters: AthleteFilters,
): Promise<AthleteListItem[]> {
  // `matching` is a second embed of enrollments used only to filter by modality/level;
  // `enrollments` keeps every enrollment for display.
  let query = client
    .from("profiles")
    .select(
      "id, username, first_name, first_surname, enrollments(modality, level, disciplines(name, has_levels)), matching:enrollments(id, disciplines!inner(has_levels)), personal_data(photo_path)",
    )
    .eq("role", "athlete")
    .eq("status", filters.status);

  for (const term of searchTerms(filters.q)) {
    const like = `%${term}%`;
    query = query.or(
      [
        `first_name.ilike.${like}`,
        `second_name.ilike.${like}`,
        `first_surname.ilike.${like}`,
        `second_surname.ilike.${like}`,
        `username.ilike.%${fold(term)}%`,
      ].join(","),
    );
  }

  if (filters.modality || filters.level !== null) {
    // Porras is stored as recreational but has no modality (L65): it is not "Recreativo".
    if (filters.modality) {
      query = query.eq("matching.modality", filters.modality).eq("matching.disciplines.has_levels", true);
    }
    if (filters.level !== null) {
      query = query.eq("matching.modality", "competitive").eq("matching.level", filters.level);
    }
    query = query.not("matching", "is", null);
  }

  const [{ data, error }, answers] = await Promise.all([
    query.order("first_name", { ascending: true }).order("first_surname", { ascending: true }),
    filters.photos ? loadImageAnswers(client) : null,
  ]);
  if (error) throw new Error(`profiles: ${error.message}`);

  // No answer is a no (ADR-0040): only a yes leaves the list of those who cannot be published.
  const answerFor = (id: string) => answers?.get(id) ?? "none";
  const rows = data.filter((row) => !filters.photos || (answerFor(row.id) === "yes") === (filters.photos === "si"));
  const photos = await signPhotoUrls(client, rows.map((row) => row.personal_data?.photo_path));

  return rows.map((row) => ({
    id: row.id,
    username: row.username,
    name: `${row.first_name} ${row.first_surname}`,
    initials: initialsOf(row.first_name, row.first_surname),
    photoUrl: photos.get(row.personal_data?.photo_path ?? "") ?? null,
    imageAnswer: filters.photos ? answerFor(row.id) : null,
    enrollments: row.enrollments
      .map((enrollment) => ({
        discipline: enrollment.disciplines?.name ?? "",
        hasLevels: enrollment.disciplines?.has_levels ?? true,
        modality: enrollment.modality,
        level: enrollment.level,
      }))
      .sort((a, b) => a.modality.localeCompare(b.modality)),
  }));
}

/** Disciplines offered when creating an athlete: only active ones (ADR-0008, S6). */
export async function listActiveDisciplines(client: Client): Promise<DisciplineOption[]> {
  const { data, error } = await client
    .from("disciplines")
    .select("id, name, has_levels")
    .eq("active", true)
    .order("name", { ascending: true });
  if (error) throw new Error(`disciplines: ${error.message}`);
  return (data ?? []).map((row) => ({ id: row.id, name: row.name, hasLevels: row.has_levels }));
}
