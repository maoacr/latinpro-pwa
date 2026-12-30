"use server";

import type { AccountClients } from "@/lib/accounts/provision-account";
import { PHOTO_FIELD, type PhotoResult } from "@/lib/photos/photo";
import { removeProfilePhoto, saveProfilePhoto } from "@/lib/photos/store";
import { athleteSession } from "@/lib/plans/session";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Photo of the signed-in athlete in "Mi cuenta" (ADR-0035). The profile is always her
 * own: no id comes from the browser, and the database checks it again.
 */

async function ownPhoto(
  change: (clients: AccountClients, userId: string) => Promise<PhotoResult>,
): Promise<PhotoResult> {
  try {
    const session = await athleteSession({ redirectAway: false });
    if (!session) return { status: "forbidden" };
    return await change({ session: session.supabase, admin: createAdminClient() }, session.userId);
  } catch (error) {
    console.error(`ownPhoto: ${error instanceof Error ? error.name : "unknown error"}`);
    return { status: "error" };
  }
}

/** "Agregar foto" and "Cambiar foto". */
export async function saveOwnPhotoAction(data: FormData): Promise<PhotoResult> {
  return ownPhoto((clients, userId) => saveProfilePhoto(clients, userId, data.get(PHOTO_FIELD)));
}

/** "Quitar foto". */
export async function removeOwnPhotoAction(): Promise<PhotoResult> {
  return ownPhoto(removeProfilePhoto);
}
