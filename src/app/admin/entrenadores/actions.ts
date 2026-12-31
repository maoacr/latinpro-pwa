"use server";

import { revalidatePath } from "next/cache";

import { correctDocument } from "@/lib/accounts/correct-document";
import type { CorrectDocumentResult, DocumentFormValues } from "@/lib/accounts/document";
import type { AccountClients } from "@/lib/accounts/provision-account";
import { createCoach } from "@/lib/coaches/create-coach";
import { type DeleteCoachResult, type RetireCoachValues, parseRetireCoach } from "@/lib/coaches/leave";
import { deleteCoach, reactivateCoach, retireCoach } from "@/lib/coaches/leave-coach";
import { removeCoachPhoto, saveCoachPhoto, updateCoach } from "@/lib/coaches/manage-coach";
import {
  COACHES_PATH,
  type CoachFormValues,
  type CoachNameValues,
  type CreateCoachResult,
  type UpdateCoachResult,
  coachPath,
} from "@/lib/coaches/schema";
import { type ChangeResult, type Confirmation, confirmationSchema } from "@/lib/hours/hours";
import { PHOTO_FIELD, type PhotoResult } from "@/lib/photos/photo";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/*
 * Server actions of the admin coach screens. The caller is checked inside each operation
 * (active admin), so calling an action directly is safe too.
 */

async function clients(context: string): Promise<AccountClients | null> {
  try {
    return { session: await createClient(), admin: createAdminClient() };
  } catch (error) {
    console.error(`${context}: Supabase is not configured: ${String(error)}`);
    return null;
  }
}

/** "Nuevo entrenador", with her optional photo. */
export async function createCoachAction(
  values: CoachFormValues,
  photo?: FormData,
): Promise<CreateCoachResult> {
  const supabase = await clients("createCoach");
  if (!supabase) return { status: "error" };
  const result = await createCoach(values, supabase, photo?.get(PHOTO_FIELD));
  if (result.status === "created") revalidatePath(COACHES_PATH);
  return result;
}

/** "Editar entrenador": her names. */
export async function updateCoachAction(id: string, values: CoachNameValues): Promise<UpdateCoachResult> {
  const supabase = await clients("updateCoach");
  if (!supabase) return { status: "error" };
  const result = await updateCoach(id, values, supabase);
  if (result.status === "saved") revalidatePath(COACHES_PATH);
  return result;
}

/** "Corregir documento" (L86). */
export async function correctCoachDocumentAction(id: string, values: DocumentFormValues): Promise<CorrectDocumentResult> {
  const supabase = await clients("correctDocument");
  if (!supabase) return { status: "error" };
  const result = await correctDocument(supabase.session, "coach", id, values);
  if (result.status === "saved") revalidatePath(coachPath(id));
  return result;
}

/** "Editar entrenador": sets or replaces her photo. */
export async function saveCoachPhotoAction(id: string, data: FormData): Promise<PhotoResult> {
  const supabase = await clients("coachPhoto");
  if (!supabase) return { status: "error" };
  const result = await saveCoachPhoto(id, data.get(PHOTO_FIELD), supabase);
  if (result.status === "saved") revalidatePath(COACHES_PATH);
  return result;
}

/** "Editar entrenador": removes her photo. */
export async function removeCoachPhotoAction(id: string): Promise<PhotoResult> {
  const supabase = await clients("coachPhoto");
  if (!supabase) return { status: "error" };
  const result = await removeCoachPhoto(id, supabase);
  if (result.status === "saved") revalidatePath(COACHES_PATH);
  return result;
}

/** Runs a change of her account; anything unexpected answers error. */
async function leave<R extends { status: string }>(
  context: string,
  run: (clients: AccountClients) => Promise<R>,
): Promise<R | { status: "error" }> {
  const supabase = await clients(context);
  if (!supabase) return { status: "error" };
  try {
    const result = await run(supabase);
    // Her groups and classes are on the screens of every role.
    if (result.status === "saved" || result.status === "deleted") revalidatePath("/", "layout");
    return result;
  } catch (error) {
    console.error(`${context}: ${error instanceof Error ? error.message : String(error)}`);
    return { status: "error" };
  }
}

/** "Dar de baja": asks to confirm when booked classes are lost. */
export async function retireCoachAction(
  id: string,
  values: RetireCoachValues,
  confirmation: Confirmation | null,
): Promise<ChangeResult> {
  const parsed = parseRetireCoach(values, Object.keys(values.replacements ?? {}));
  const confirmed = confirmationSchema.safeParse(confirmation);
  if (!parsed.success || !confirmed.success) return { status: "error" };
  return leave("retireCoach", ({ session }) => retireCoach(session, id, parsed.data, confirmed.data));
}

export async function reactivateCoachAction(id: string): Promise<ChangeResult> {
  return leave("reactivateCoach", ({ session }) => reactivateCoach(session, id));
}

/** "Eliminar", only without history or groups. */
export async function deleteCoachAction(id: string): Promise<DeleteCoachResult> {
  return leave("deleteCoach", (supabase) => deleteCoach(id, supabase));
}
