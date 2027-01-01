import "server-only";

import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { AccountClients } from "@/lib/accounts/provision-account";
import { UUID } from "@/lib/athletes/schema";
import { FILE_TYPES } from "@/lib/files/kind";
import { lightenFile } from "@/lib/files/lighten";
import { SIGNATURES_BUCKET } from "@/lib/image-use/signature-store";
import type { Database } from "@/lib/supabase/database.types";

import { loadDocumentLimit } from "./data";
import {
  type Audience,
  DELETE_WORD,
  DOCUMENTS_BUCKET,
  type DeleteDocumentResult,
  type DeleteManyResult,
  INBOX_BUCKET,
  type SaveDocumentInput,
  type SaveDocumentResult,
  isObjectOf,
  objectName,
} from "./document";

/*
 * Changes of the documents (ADR-0014, ADR-0033, L88).
 *
 * The browser leaves the file in the inbox: a function of the app takes less than a document
 * can weigh, Storage does not. The server reads it from there, checks what it really is, makes
 * it lighter and keeps the result where no client key writes. Then the database links it, or
 * deletes the row, with the session of whoever asks: it decides who may change what.
 *
 * A row goes before its file, so a file without a row is never of anybody and nobody opens it.
 * If deleting the file fails, the hourly job does it (leftover_document_files). Logs carry only
 * names of errors and codes: never a path, a name or a link.
 */

type Client = SupabaseClient<Database>;

const ERROR = { status: "error" } as const;
const FORBIDDEN = { status: "forbidden" } as const;

/** The answers of save_document in our words. */
const STATUS = {
  saved: "saved",
  exists: "exists",
  not_requested: "not-requested",
  not_found: "not-found",
} as const;

/** Storage takes up to 1000 per call. */
const DELETE_BATCH = 200;

function logError(context: string, error: { name?: string; code?: string }) {
  console.error(`documents: ${context} ${error.code ?? error.name ?? "unknown"}`);
}

async function removeFiles(admin: Client, bucket: string, paths: readonly string[]): Promise<void> {
  for (let start = 0; start < paths.length; start += DELETE_BATCH) {
    const { error } = await admin.storage.from(bucket).remove(paths.slice(start, start + DELETE_BATCH));
    if (error) logError(`remove from ${bucket}`, error);
  }
}

async function keepChecked(
  { session, admin }: AccountClients,
  ownerId: string,
  { inboxPath, requestId, replace }: SaveDocumentInput,
): Promise<SaveDocumentResult> {
  const left = await admin.storage.from(INBOX_BUCKET).download(inboxPath);
  if (left.error) {
    logError("download", left.error);
    return ERROR;
  }
  if (left.data.size > (await loadDocumentLimit(session))) return { status: "too-large" };
  const file = await lightenFile(new Uint8Array(await left.data.arrayBuffer()));
  // The browser turns every photo into WebP or JPEG: a PNG did not come through our screen.
  if (!file || file.kind === "png") return { status: "invalid" };

  const { type } = FILE_TYPES[file.kind];
  const path = objectName(ownerId, type, randomUUID());
  const uploaded = await admin.storage.from(DOCUMENTS_BUCKET).upload(path, file.bytes, {
    contentType: type,
    // No cache keeps the file longer than the link that opened it.
    cacheControl: "0",
    upsert: false,
  });
  if (uploaded.error) {
    logError("upload", uploaded.error);
    return ERROR;
  }

  const { data, error } = await session.rpc("save_document", {
    p_owner_id: ownerId,
    p_request_id: requestId,
    p_path: path,
    p_replace: replace,
  });
  const answer = data as { status: "saved" | "exists" | "not_requested" | "not_found"; replaced?: string | null } | null;
  if (error || answer?.status !== "saved") await removeFiles(admin, DOCUMENTS_BUCKET, [path]);
  if (error) {
    if (error.code === "42501") return FORBIDDEN;
    logError("save", error);
    return ERROR;
  }
  if (answer?.replaced) await removeFiles(admin, DOCUMENTS_BUCKET, [answer.replaced]);
  return { status: answer ? STATUS[answer.status] : "error" };
}

/**
 * Keeps the file that the browser left in the inbox. The caller has checked that `session` is
 * the owner or an admin; the database checks it again.
 */
export async function saveDocument(
  clients: AccountClients,
  ownerId: string,
  input: SaveDocumentInput,
): Promise<SaveDocumentResult> {
  if (!UUID.test(ownerId) || !isObjectOf(ownerId, input.inboxPath)) return { status: "invalid" };
  try {
    return UUID.test(input.requestId) ? await keepChecked(clients, ownerId, input) : { status: "invalid" };
  } finally {
    await removeFiles(clients.admin, INBOX_BUCKET, [input.inboxPath]);
  }
}

/** Deleting one that is already gone answers the same: there is nothing left of it. */
export async function deleteDocument(
  { session, admin }: AccountClients,
  documentId: string,
): Promise<DeleteDocumentResult> {
  if (!UUID.test(documentId)) return ERROR;
  const { data: path, error } = await session.rpc("delete_document", { p_document_id: documentId });
  if (error) {
    logError("delete", error);
    return ERROR;
  }
  if (path) await removeFiles(admin, DOCUMENTS_BUCKET, [path]);
  return { status: "deleted" };
}

async function finishMany(
  admin: Client,
  { data, error }: { data: string[] | null; error: { code?: string } | null },
): Promise<DeleteManyResult> {
  if (error?.code === "42501") return FORBIDDEN;
  if (error) {
    logError("delete many", error);
    return ERROR;
  }
  if (data === null) return { status: "changed" };
  await removeFiles(admin, DOCUMENTS_BUCKET, data);
  return { status: "deleted", count: data.length };
}

/** Every document of an athlete or a coach, confirmed by typing (ADR-0033). */
export async function deleteDocumentsOf(
  { session, admin }: AccountClients,
  ownerId: string,
  confirmation: string,
): Promise<DeleteManyResult> {
  if (!UUID.test(ownerId) || confirmation.trim() !== DELETE_WORD) return ERROR;
  return finishMany(admin, await session.rpc("delete_documents_of", { p_owner_id: ownerId }));
}

/** Every document of every athlete, or of every coach, if there are still as many as the admin confirmed. */
export async function deleteEveryDocument(
  { session, admin }: AccountClients,
  audience: Audience,
  expected: number,
  confirmation: string,
): Promise<DeleteManyResult> {
  if (!Number.isInteger(expected) || confirmation.trim() !== DELETE_WORD) return ERROR;
  return finishMany(admin, await session.rpc("delete_all_documents", { p_audience: audience, p_expected: expected }));
}

/**
 * The files of an athlete who was just retired, or of a coach whose account was deleted: the
 * database already deleted their rows. A failure is only logged, because the rest is done.
 */
export async function deleteFilesOf(admin: Client, ownerId: string): Promise<void> {
  for (const bucket of [DOCUMENTS_BUCKET, INBOX_BUCKET, SIGNATURES_BUCKET]) {
    try {
      const { data, error } = await admin.storage.from(bucket).list(ownerId, { limit: 1000 });
      if (error) logError(`list ${bucket}`, error);
      else if (data.length) await removeFiles(admin, bucket, data.map((file) => `${ownerId}/${file.name}`));
    } catch (error) {
      logError(`empty ${bucket}`, error instanceof Error ? error : {});
    }
  }
}

/** The hourly job: files that no document and no permission uses (ADR-0028). Running it twice changes nothing. */
export async function deleteLeftoverFiles(admin: Client): Promise<{ files: number }> {
  const { data, error } = await admin.rpc("leftover_document_files");
  if (error) throw new Error(`leftover_document_files: ${error.code}`);
  for (const bucket of [DOCUMENTS_BUCKET, INBOX_BUCKET]) {
    await removeFiles(admin, bucket, data.filter((file) => file.bucket === bucket).map((file) => file.path));
  }
  return { files: data.length };
}
