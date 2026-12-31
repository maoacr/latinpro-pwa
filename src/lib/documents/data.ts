import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { DOCUMENT_MAX_BYTES_DEFAULT, documentUploadLimit } from "@/lib/payments/files";
import type { Database } from "@/lib/supabase/database.types";

import { type Audience, type ChecklistItem, DOCUMENTS_BUCKET, type DeliveredDocument } from "./document";
import { type DocumentFilters, documentWords } from "./filters";

/*
 * Reads of the documents with the client of whoever is signed in: the database gives her own to an
 * athlete, also the ones of her athletes of today to a coach, and all to an admin (ADR-0036). The
 * path of a file never reaches the browser. Errors carry only the table and the code.
 */

type Client = SupabaseClient<Database>;

/** Life of the link to a file: the time to open it. */
export const DOCUMENT_URL_SECONDS = 60;

const FILE_COLUMNS = "id, request_id, mime_type, size_bytes, uploaded_at, uploaded_by, requested_documents(name)";

type FileRow = {
  id: string;
  request_id: string;
  mime_type: string;
  size_bytes: number;
  uploaded_at: string;
  uploaded_by: string | null;
  requested_documents: { name: string };
};

const toDocument = (row: FileRow, ownerId: string): DeliveredDocument => ({
  id: row.id,
  name: row.requested_documents.name,
  mimeType: row.mime_type,
  sizeBytes: row.size_bytes,
  uploadedAt: row.uploaded_at,
  byAcademy: row.uploaded_by !== ownerId,
});

async function filesOf(client: Client, ownerId: string): Promise<FileRow[]> {
  const { data, error } = await client.from("documents").select(FILE_COLUMNS).eq("owner_id", ownerId);
  if (error) throw new Error(`documents: ${error.code}`);
  return data;
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "es");

/** The delivered ones, in order of name: what the coach of an athlete reads. */
export async function listDeliveredDocuments(client: Client, ownerId: string): Promise<DeliveredDocument[]> {
  return (await filesOf(client, ownerId)).map((row) => toDocument(row, ownerId)).sort(byName);
}

/**
 * What the academy asks of a person, with what was delivered: the pending ones first, then the
 * delivered ones, and at the end the files of what is no longer asked.
 */
export async function loadChecklist(client: Client, audience: Audience, ownerId: string): Promise<ChecklistItem[]> {
  const [files, requests] = await Promise.all([
    filesOf(client, ownerId),
    client.from("requested_documents").select("id, name, active").eq("audience", audience),
  ]);
  if (requests.error) throw new Error(`requested_documents: ${requests.error.code}`);
  const delivered = new Map(files.map((row) => [row.request_id, toDocument(row, ownerId)]));
  const place = ({ requested, document }: ChecklistItem) => (requested ? (document ? 1 : 0) : 2);
  return requests.data
    .map(({ id, name, active }) => ({ requestId: id, name, requested: active, document: delivered.get(id) ?? null }))
    .filter(({ requested, document }) => requested || document)
    .sort((a, b) => place(a) - place(b) || byName(a, b));
}

export type ListedDocument = DeliveredDocument & { ownerId: string; ownerName: string };

const DAY_MS = 86_400_000;

/** Newest first, and whether there are more than the ones shown. */
export async function listDocuments(
  client: Client,
  filters: DocumentFilters,
  now: Date,
): Promise<{ documents: ListedDocument[]; more: boolean }> {
  const { data, error } = await client.rpc("list_documents", {
    p_audience: filters.audience,
    p_words: documentWords(filters),
    p_since: filters.days === null ? undefined : new Date(now.getTime() - filters.days * DAY_MS).toISOString(),
    p_limit: filters.shown + 1,
  });
  if (error) throw new Error(`list_documents: ${error.code}`);
  return {
    documents: data.slice(0, filters.shown).map((row) => ({
      id: row.id,
      name: row.name,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      uploadedAt: row.uploaded_at,
      byAcademy: row.by_academy,
      ownerId: row.owner_id,
      ownerName: row.owner_name,
    })),
    more: data.length > filters.shown,
  };
}

export type DocumentTotals = { documents: number; people: number };

export async function loadDocumentTotals(client: Client, audience: Audience): Promise<DocumentTotals> {
  const { data, error } = await client.rpc("document_totals", { p_audience: audience });
  if (error) throw new Error(`document_totals: ${error.code}`);
  return data as DocumentTotals;
}

/** The limit of a file: the setting of the admin, 10 MB by default (L57). */
export async function loadDocumentLimit(client: Client): Promise<number> {
  const { data, error } = await client.from("settings").select("value").eq("key", "document_max_bytes").maybeSingle();
  if (error) throw new Error(`settings: ${error.code}`);
  const bytes = Number(data?.value);
  return documentUploadLimit(Number.isInteger(bytes) && bytes >= 1 ? bytes : DOCUMENT_MAX_BYTES_DEFAULT);
}

/** Short-lived link to the file, or null when she may not read it or it is not there. */
export async function documentUrl(client: Client, documentId: string): Promise<string | null> {
  const { data, error } = await client.from("documents").select("path").eq("id", documentId).maybeSingle();
  if (error) throw new Error(`documents: ${error.code}`);
  if (!data) return null;
  const signed = await client.storage.from(DOCUMENTS_BUCKET).createSignedUrl(data.path, DOCUMENT_URL_SECONDS);
  if (signed.error) {
    console.error(`document url: ${signed.error.name}`);
    return null;
  }
  return signed.data.signedUrl;
}
