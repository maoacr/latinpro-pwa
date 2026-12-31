import type { SupabaseClient } from "@supabase/supabase-js";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";

import { type Audience, DOCUMENTS_BUCKET, INBOX_BUCKET } from "../../src/lib/documents/document";

/* Documents of the athletes and the coaches on the LOCAL Supabase stack (see local-supabase.ts). */

const [WIDTH, HEIGHT] = [1240, 1754];

/** A page as a scanner leaves it: one large photo of a paper, whose grain is what weighs. */
export async function scannedPdf(): Promise<Buffer> {
  const pixels = Buffer.alloc(WIDTH * HEIGHT * 3);
  let seed = 7;
  for (let i = 0; i < pixels.length; i += 1) {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    pixels[i] = 215 + ((seed >> 16) % 25);
  }
  const photo = await sharp(pixels, { raw: { width: WIDTH, height: HEIGHT, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]).drawImage(await pdf.embedJpg(photo), { x: 0, y: 0, width: 595, height: 842 });
  return Buffer.from(await pdf.save());
}

export type StoredFile = { path: string; size: number };

/** Files in the folder of a person, in the inbox or among the documents. */
export async function documentFiles(
  client: SupabaseClient,
  ownerId: string,
  bucket: typeof DOCUMENTS_BUCKET | typeof INBOX_BUCKET = DOCUMENTS_BUCKET,
): Promise<StoredFile[]> {
  const { data, error } = await client.storage.from(bucket).list(ownerId);
  if (error) throw new Error(`${bucket}: ${error.message}`);
  return (data ?? []).map((file) => ({ path: `${ownerId}/${file.name}`, size: Number(file.metadata?.size) }));
}

/** The documents of a person, with the request each one answers. */
export async function storedDocuments(client: SupabaseClient, ownerId: string): Promise<Array<{ id: string; request_id: string }>> {
  const { data, error } = await client.from("documents").select("id, request_id").eq("owner_id", ownerId);
  if (error) throw new Error(`documents: ${error.message}`);
  return data as Array<{ id: string; request_id: string }>;
}

/**
 * Something the academy asks to every athlete or coach. The list is of the whole academy, so the
 * specs that run at the same time see it too: give it a name of its own, and remove it at the end.
 */
export async function seedRequest(client: SupabaseClient, audience: Audience, name: string): Promise<string> {
  const { data, error } = await client.from("requested_documents").insert({ audience, name }).select("id").single();
  if (error) throw new Error(`requested_documents: ${error.message}`);
  return (data as { id: string }).id;
}

/** Removes the requests with these names and whatever was delivered for them. */
export async function removeRequests(client: SupabaseClient, names: readonly string[]) {
  const { data, error } = await client.from("requested_documents").select("id").in("name", names);
  if (error) throw new Error(`requested_documents: ${error.message}`);
  const ids = (data as Array<{ id: string }>).map(({ id }) => id);
  for (const [table, column] of [["documents", "request_id"], ["requested_documents", "id"]] as const) {
    const removed = await client.from(table).delete().in(column, ids);
    if (removed.error) throw new Error(`${table}: ${removed.error.message}`);
  }
}

/** A document already delivered, as if `uploadedBy` had uploaded it. */
export async function seedDocument(client: SupabaseClient, ownerId: string, requestId: string, uploadedBy: string) {
  const path = `${ownerId}/${crypto.randomUUID()}.pdf`;
  const pdf = await PDFDocument.create();
  pdf.addPage([595, 842]);
  const bytes = await pdf.save();
  const uploaded = await client.storage.from(DOCUMENTS_BUCKET).upload(path, bytes, { contentType: "application/pdf" });
  if (uploaded.error) throw new Error(`${DOCUMENTS_BUCKET}: ${uploaded.error.message}`);
  const { error } = await client.from("documents").insert({
    owner_id: ownerId,
    request_id: requestId,
    path,
    mime_type: "application/pdf",
    size_bytes: bytes.length,
    checksum: "e2e",
    uploaded_by: uploadedBy,
  });
  if (error) throw new Error(`documents: ${error.message}`);
}

export async function removeDocuments(client: SupabaseClient, ownerIds: readonly string[]) {
  for (const id of ownerIds) {
    for (const bucket of [DOCUMENTS_BUCKET, INBOX_BUCKET] as const) {
      const files = await documentFiles(client, id, bucket);
      if (files.length) await client.storage.from(bucket).remove(files.map(({ path }) => path));
    }
  }
}
