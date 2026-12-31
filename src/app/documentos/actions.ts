"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { AccountClients } from "@/lib/accounts/provision-account";
import { anySession } from "@/lib/auth/role-session";
import type { DeleteDocumentResult, SaveDocumentInput, SaveDocumentResult } from "@/lib/documents/document";
import { OWN_DOCUMENTS_PATH } from "@/lib/documents/paths";
import { deleteDocument, saveDocument } from "@/lib/documents/store";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Documents of the signed-in athlete or coach (ADR-0033). The owner is always herself: no id of a
 * person comes from the browser, and the database checks it again.
 */

const input = z.object({ inboxPath: z.string().max(100), requestId: z.uuid(), replace: z.boolean() });

async function own<Result extends { status: string }>(
  change: (clients: AccountClients, userId: string) => Promise<Result>,
): Promise<Result | { status: "forbidden" | "error" }> {
  try {
    const session = await anySession();
    if (!session || session.role === "admin") return { status: "forbidden" };
    const result = await change({ session: session.supabase, admin: createAdminClient() }, session.userId);
    revalidatePath(OWN_DOCUMENTS_PATH[session.role]);
    return result;
  } catch (error) {
    console.error(`ownDocuments: ${error instanceof Error ? error.name : "unknown error"}`);
    return { status: "error" };
  }
}

/** "Subir documento". */
export async function saveOwnDocumentAction(values: SaveDocumentInput): Promise<SaveDocumentResult> {
  const parsed = input.safeParse(values);
  if (!parsed.success) return { status: "invalid" };
  return own((clients, userId) => saveDocument(clients, userId, parsed.data));
}

/** "Eliminar" of one of hers. */
export async function deleteOwnDocumentAction(documentId: string): Promise<DeleteDocumentResult> {
  return own((clients) => deleteDocument(clients, String(documentId)));
}
