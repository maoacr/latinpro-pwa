"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { AccountClients } from "@/lib/accounts/provision-account";
import { roleSession } from "@/lib/auth/role-session";
import {
  AUDIENCES,
  type Audience,
  type DeleteDocumentResult,
  type DeleteManyResult,
  type SaveDocumentInput,
  type SaveDocumentResult,
} from "@/lib/documents/document";
import { ADMIN_DOCUMENTS_PATH } from "@/lib/documents/paths";
import type { SaveRequestResult, SwitchRequestResult } from "@/lib/documents/requests";
import { saveRequestedDocument, switchRequestedDocument } from "@/lib/documents/requests-store";
import { deleteDocument, deleteDocumentsOf, deleteEveryDocument, saveDocument } from "@/lib/documents/store";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * What the academy requests, and the documents of any athlete or coach, for an active admin
 * (ADR-0033). The database checks the admin again and audits every change with her as the actor.
 */

const input = z.object({ inboxPath: z.string().max(100), requestId: z.uuid(), replace: z.boolean() });
const audienceInput = z.enum(AUDIENCES);

async function asAdmin<Result extends { status: string }>(
  change: (clients: AccountClients) => Promise<Result>,
): Promise<Result | { status: "forbidden" | "error" }> {
  try {
    const session = await roleSession("admin", { redirectAway: false });
    if (!session) return { status: "forbidden" };
    const result = await change({ session: session.supabase, admin: createAdminClient() });
    revalidatePath(ADMIN_DOCUMENTS_PATH);
    revalidatePath("/admin/deportistas/[id]", "page");
    revalidatePath("/admin/entrenadores/[id]", "page");
    return result;
  } catch (error) {
    console.error(`adminDocuments: ${error instanceof Error ? error.name : "unknown error"}`);
    return { status: "error" };
  }
}

/** Adds a document to a list (`requestId` null) or corrects its name. */
export async function saveRequestAction(
  audience: Audience,
  requestId: string | null,
  name: string,
): Promise<SaveRequestResult> {
  const asked = audienceInput.safeParse(audience);
  if (!asked.success) return { status: "invalid" };
  return asAdmin(({ session }) =>
    saveRequestedDocument(session, { audience: asked.data, requestId, name: String(name) }),
  );
}

/** "Dejar de pedir" and "Volver a pedir". */
export async function switchRequestAction(requestId: string, active: boolean): Promise<SwitchRequestResult> {
  return asAdmin(({ session }) => switchRequestedDocument(session, String(requestId), active === true));
}

/** "Subir documento" for an athlete or a coach. */
export async function savePersonDocumentAction(
  ownerId: string,
  values: SaveDocumentInput,
): Promise<SaveDocumentResult> {
  const parsed = input.safeParse(values);
  if (!parsed.success) return { status: "invalid" };
  return asAdmin((clients) => saveDocument(clients, ownerId, parsed.data));
}

/** "Eliminar" of one document of anybody. */
export async function deletePersonDocumentAction(documentId: string): Promise<DeleteDocumentResult> {
  return asAdmin((clients) => deleteDocument(clients, String(documentId)));
}

/** "Eliminar todos" of a person, with the typed word. */
export async function deleteDocumentsOfAction(ownerId: string, confirmation: string): Promise<DeleteManyResult> {
  return asAdmin((clients) => deleteDocumentsOf(clients, ownerId, String(confirmation)));
}

/** "Eliminar todos los documentos" of every athlete, or of every coach, with the count and the typed word. */
export async function deleteEveryDocumentAction(
  audience: Audience,
  expected: number,
  confirmation: string,
): Promise<DeleteManyResult> {
  const asked = audienceInput.safeParse(audience);
  if (!asked.success) return { status: "error" };
  return asAdmin((clients) => deleteEveryDocument(clients, asked.data, expected, String(confirmation)));
}
