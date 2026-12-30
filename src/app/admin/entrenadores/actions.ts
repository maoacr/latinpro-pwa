"use server";

import { revalidatePath } from "next/cache";

import type { AccountClients } from "@/lib/accounts/provision-account";
import { createCoach } from "@/lib/coaches/create-coach";
import { removeCoachPhoto, saveCoachPhoto, updateCoach } from "@/lib/coaches/manage-coach";
import {
  COACHES_PATH,
  type CoachFormValues,
  type CoachNameValues,
  type CreateCoachResult,
  type UpdateCoachResult,
} from "@/lib/coaches/schema";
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
