"use server";

import { revalidatePath } from "next/cache";

import { correctDocument } from "@/lib/accounts/correct-document";
import type { CorrectDocumentResult, DocumentFormValues } from "@/lib/accounts/document";
import type { IdentityFormValues } from "@/lib/accounts/identity-schema";
import type { AccountClients } from "@/lib/accounts/provision-account";
import { createAdmin, reactivateAdmin, retireAdmin } from "@/lib/admins/manage";
import { ADMINS_PATH, LOCKED_ACCOUNTS_PATH, adminPath } from "@/lib/admins/paths";
import type { CreateAdminResult } from "@/lib/admins/schema";
import type { InactivateFormValues } from "@/lib/athletes/profile-schema";
import type { UnlockResult } from "@/lib/auth/account-lock";
import { unlockAccount } from "@/lib/auth/account-locks-data";
import type { ChangeResult } from "@/lib/hours/hours";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/*
 * Server actions of the accounts (ADR-0036, L97). Each operation checks the active admin again,
 * so calling an action directly is safe too.
 */

/** Runs a change and renews the screens that show it; anything unexpected answers error. */
async function change<R extends { status: string }>(
  context: string,
  paths: readonly string[],
  run: (clients: AccountClients) => Promise<R>,
): Promise<R | { status: "error" }> {
  try {
    const result = await run({ session: await createClient(), admin: createAdminClient() });
    for (const path of paths) revalidatePath(path);
    return result;
  } catch (error) {
    console.error(`${context}: ${error instanceof Error ? error.message : String(error)}`);
    return { status: "error" };
  }
}

/** "Nueva cuenta de admin". */
export async function createAdminAction(values: IdentityFormValues): Promise<CreateAdminResult> {
  return change("createAdmin", [ADMINS_PATH], (clients) => createAdmin(values, clients));
}

/** "Dar de baja" another admin, with a reason. */
export async function retireAdminAction(id: string, values: InactivateFormValues): Promise<ChangeResult> {
  return change("retireAdmin", [ADMINS_PATH, adminPath(id)], ({ session }) => retireAdmin(session, id, values));
}

export async function reactivateAdminAction(id: string): Promise<ChangeResult> {
  return change("reactivateAdmin", [ADMINS_PATH, adminPath(id)], ({ session }) => reactivateAdmin(session, id));
}

/** "Corregir documento" of another admin. */
export async function correctAdminDocumentAction(id: string, values: DocumentFormValues): Promise<CorrectDocumentResult> {
  return change("correctDocument", [adminPath(id)], ({ session }) => correctDocument(session, "admin", id, values));
}

/** "Desbloquear" the account of anybody. */
export async function unlockAccountAction(id: string): Promise<UnlockResult> {
  return change("unlockAccount", [LOCKED_ACCOUNTS_PATH, "/admin"], ({ session }) => unlockAccount(session, id));
}
