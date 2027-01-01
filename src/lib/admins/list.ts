import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { DocType } from "@/lib/accounts/doc-types";
import { UUID } from "@/lib/athletes/schema";
import { statusReasonText } from "@/lib/athletes/status-reasons";
import type { PersonName } from "@/lib/people/full-name";
import { initialsOf } from "@/lib/photos/photo";
import { signPhotoUrl, signPhotoUrls } from "@/lib/photos/store";
import type { Database } from "@/lib/supabase/database.types";

/*
 * Reads of "Cuentas de admin" (ADR-0036, L97) with the signed-in admin's client: RLS lets an
 * active admin read every profile.
 */

type Client = SupabaseClient<Database>;

export type AdminListItem = {
  id: string;
  name: string;
  active: boolean;
  /** Why she left, or null while she is active. */
  reason: string | null;
  createdAt: string;
  initials: string;
  /** Short-lived link to her photo, or null. */
  photoUrl: string | null;
};

const byName = (a: AdminListItem, b: AdminListItem) => a.name.localeCompare(b.name, "es");

/** Every admin, active ones first, then by name. */
export async function listAdmins(client: Client): Promise<AdminListItem[]> {
  const { data, error } = await client
    .from("profiles")
    .select("id, first_name, first_surname, status, status_reason_kind, status_reason, created_at, personal_data(photo_path)")
    .eq("role", "admin");
  if (error) throw new Error(`profiles: ${error.code}`);
  const photos = await signPhotoUrls(client, data.map((row) => row.personal_data?.photo_path));
  return data
    .map((row) => ({
      id: row.id,
      name: `${row.first_name} ${row.first_surname}`,
      active: row.status === "active",
      reason: row.status === "active" ? null : statusReasonText(row.status_reason_kind, row.status_reason),
      createdAt: row.created_at,
      initials: initialsOf(row.first_name, row.first_surname),
      photoUrl: photos.get(row.personal_data?.photo_path ?? "") ?? null,
    }))
    .sort((a, b) => Number(b.active) - Number(a.active) || byName(a, b));
}

export type Admin = AdminListItem & {
  names: PersonName;
  username: string;
  docType: DocType;
  docNumber: string;
  /** She writes it in "Mi cuenta" (ADR-0035). */
  phone: string | null;
};

/** One admin; null when there is no such admin. */
export async function getAdmin(client: Client, id: string): Promise<Admin | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await client
    .from("profiles")
    .select(
      "id, username, first_name, second_name, first_surname, second_surname, doc_type, doc_number, status, status_reason_kind, status_reason, created_at, personal_data(photo_path, phone)",
    )
    .eq("id", id)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.code}`);
  if (!data) return null;
  return {
    id: data.id,
    name: `${data.first_name} ${data.first_surname}`,
    active: data.status === "active",
    reason: data.status === "active" ? null : statusReasonText(data.status_reason_kind, data.status_reason),
    createdAt: data.created_at,
    initials: initialsOf(data.first_name, data.first_surname),
    photoUrl: await signPhotoUrl(client, data.personal_data?.photo_path ?? null),
    names: {
      firstName: data.first_name,
      secondName: data.second_name,
      firstSurname: data.first_surname,
      secondSurname: data.second_surname,
    },
    username: data.username,
    docType: data.doc_type,
    docNumber: data.doc_number,
    phone: data.personal_data?.phone ?? null,
  };
}
