import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { statusReasonText } from "@/lib/athletes/status-reasons";
import { initialsOf } from "@/lib/photos/photo";
import { coachesWithoutPersonalized } from "@/lib/hours/data";
import { signPhotoUrls } from "@/lib/photos/store";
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
  /** Why she left, or null while she is active. */
  reason: string | null;
  /** Disciplines of the groups she coaches, without repeats. */
  disciplines: string[];
  groupCount: number;
  /** False: the admin took her out of the personalized classes (L81). */
  takesPersonalized: boolean;
  initials: string;
  /** Short-lived link to her photo, or null. */
  photoUrl: string | null;
};

const byName = (a: CoachListItem, b: CoachListItem) => a.name.localeCompare(b.name, "es");
const inactiveLast = (coach: CoachListItem) => (coach.status === "active" ? 0 : 1);

/** Every coach, active ones first, then by name. */
export async function listCoaches(client: Client): Promise<CoachListItem[]> {
  const [{ data, error }, without] = await Promise.all([
    client
      .from("profiles")
      .select("id, first_name, first_surname, status, status_reason_kind, status_reason, groups(id, disciplines(name)), personal_data(photo_path)")
      .eq("role", "coach"),
    coachesWithoutPersonalized(client),
  ]);
  if (error) throw new Error(`profiles: ${error.message}`);

  const rows = data ?? [];
  const photos = await signPhotoUrls(client, rows.map((row) => row.personal_data?.photo_path));

  return rows
    .map((row) => ({
      id: row.id,
      name: `${row.first_name} ${row.first_surname}`,
      status: row.status,
      reason: row.status === "active" ? null : statusReasonText(row.status_reason_kind, row.status_reason),
      disciplines: [
        ...new Set(row.groups.flatMap((group) => group.disciplines?.name ?? [])),
      ].sort((a, b) => a.localeCompare(b, "es")),
      groupCount: row.groups.length,
      takesPersonalized: !without.has(row.id),
      initials: initialsOf(row.first_name, row.first_surname),
      photoUrl: photos.get(row.personal_data?.photo_path ?? "") ?? null,
    }))
    .sort((a, b) => inactiveLast(a) - inactiveLast(b) || byName(a, b));
}
