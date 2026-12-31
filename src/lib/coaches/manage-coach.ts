import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  type AccountClients,
  callerIsActiveAdmin,
  logAccountError,
} from "@/lib/accounts/provision-account";
import type { DocType } from "@/lib/accounts/doc-types";
import { UUID } from "@/lib/athletes/schema";
import { statusReasonText } from "@/lib/athletes/status-reasons";
import type { PhotoResult } from "@/lib/photos/photo";
import { removeProfilePhoto, saveProfilePhoto } from "@/lib/photos/store";
import type { Database } from "@/lib/supabase/database.types";

import type { CoachStatus } from "./list";
import { type UpdateCoachResult, coachFieldErrors, parseCoachNames } from "./schema";

/*
 * "Editar entrenador": the coach the admin edits and the change of her names, with the
 * rules of the athlete's "Datos personales" (ADR-0006, ADR-0007): the username and the
 * document never change here, because they are what she signs in with. Every change
 * leaves a `coach.updated` audit row with the old and the new names, or is undone.
 *
 * Her photo is a separate change: it is checked here before anything is uploaded, and
 * again by the database (`set_profile_photo`), which audits it.
 */

type Client = SupabaseClient<Database>;

export type Coach = {
  id: string;
  username: string;
  firstName: string;
  secondName: string | null;
  firstSurname: string;
  secondSurname: string | null;
  docType: DocType;
  docNumber: string;
  photoPath: string | null;
  /** She writes it in "Mi cuenta" (ADR-0035). */
  phone: string | null;
  status: CoachStatus;
  /** Why she left, or null while she is active. */
  reason: string | null;
};

const LOG_PREFIX = "updateCoach";
const NAME_COLUMNS = "first_name, second_name, first_surname, second_surname" as const;

/** The coach with the signed-in admin's client (RLS); null when there is no such coach. */
export async function getCoach(client: Client, id: string): Promise<Coach | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await client
    .from("profiles")
    .select(`id, username, ${NAME_COLUMNS}, doc_type, doc_number, status, status_reason_kind, status_reason, personal_data(photo_path, phone)`)
    .eq("id", id)
    .eq("role", "coach")
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.message}`);
  return (
    data && {
      id: data.id,
      username: data.username,
      firstName: data.first_name,
      secondName: data.second_name,
      firstSurname: data.first_surname,
      secondSurname: data.second_surname,
      docType: data.doc_type,
      docNumber: data.doc_number,
      photoPath: data.personal_data?.photo_path ?? null,
      phone: data.personal_data?.phone ?? null,
      status: data.status,
      reason: data.status === "active" ? null : statusReasonText(data.status_reason_kind, data.status_reason),
    }
  );
}

export async function updateCoach(
  coachId: string,
  values: unknown,
  { session, admin }: AccountClients,
): Promise<UpdateCoachResult> {
  const fail = (context: string, error: unknown): UpdateCoachResult => {
    logAccountError(LOG_PREFIX, context, error, "");
    return { status: "error" };
  };
  const writeNames = (names: Database["public"]["Tables"]["profiles"]["Update"]) =>
    admin.from("profiles").update(names).eq("id", coachId).eq("role", "coach");

  try {
    const actorId = await callerIsActiveAdmin(session);
    if (!actorId) return { status: "forbidden" };
    if (!UUID.test(coachId)) return { status: "not-found" };

    const parsed = parseCoachNames(values);
    if (!parsed.success) return { status: "invalid", fieldErrors: coachFieldErrors(parsed.error) };

    const current = await admin
      .from("profiles")
      .select(NAME_COLUMNS)
      .eq("id", coachId)
      .eq("role", "coach")
      .maybeSingle();
    if (current.error) return fail("read", current.error);
    if (!current.data) return { status: "not-found" };

    const next = {
      first_name: parsed.data.firstName,
      second_name: parsed.data.secondName,
      first_surname: parsed.data.firstSurname,
      second_surname: parsed.data.secondSurname,
    };
    const updated = await writeNames(next);
    if (updated.error) return fail("profile", updated.error);

    const audit = await admin.from("audit_log").insert({
      actor_id: actorId,
      action: "coach.updated",
      entity: "profiles",
      entity_id: coachId,
      details: { old: current.data, new: next },
    });
    if (audit.error) {
      const undone = await writeNames(current.data);
      if (undone.error) logAccountError(LOG_PREFIX, "undo", undone.error, "");
      return fail("audit", audit.error);
    }
    return { status: "saved" };
  } catch (error) {
    return fail("unexpected", error);
  }
}

async function changePhoto(
  coachId: string,
  { session, admin }: AccountClients,
  change: (clients: AccountClients) => Promise<PhotoResult>,
): Promise<PhotoResult> {
  try {
    const allowed = (await callerIsActiveAdmin(session)) && (await getCoach(session, coachId));
    return allowed ? await change({ session, admin }) : { status: "forbidden" };
  } catch (error) {
    logAccountError("coachPhoto", "unexpected", error, "");
    return { status: "error" };
  }
}

export function saveCoachPhoto(coachId: string, file: unknown, clients: AccountClients): Promise<PhotoResult> {
  return changePhoto(coachId, clients, (checked) => saveProfilePhoto(checked, coachId, file));
}

export function removeCoachPhoto(coachId: string, clients: AccountClients): Promise<PhotoResult> {
  return changePhoto(coachId, clients, (checked) => removeProfilePhoto(checked, coachId));
}
