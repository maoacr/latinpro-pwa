import "server-only";

import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { type CleanSignature, sha256 } from "./clean-signature";

/*
 * The files of the signatures, in their own private bucket (ADR-0014, ADR-0040). Only the server
 * writes there, with the service role; reading uses the session of whoever asks, so the database
 * decides. The name of a file holds its SHA-256. Logs carry only names of errors.
 */

type Client = SupabaseClient<Database>;

export const SIGNATURES_BUCKET = "image-signatures";

function logError(context: string, error: { name?: string }) {
  console.error(`signature: ${context} ${error.name ?? "unknown"}`);
}

/** Keeps it and answers its path. */
export async function uploadSignature(admin: Client, ownerId: string, signature: CleanSignature): Promise<string> {
  const path = `${ownerId}/${randomUUID()}-${signature.sha256}.webp`;
  const { error } = await admin.storage
    .from(SIGNATURES_BUCKET)
    .upload(path, signature.bytes, { contentType: "image/webp", cacheControl: "0", upsert: false });
  if (error) throw new Error(`image-signatures: ${error.name}`);
  return path;
}

/** The answer was not saved. If this fails, the job of every hour deletes the file (ADR-0028). */
export async function discardSignature(admin: Client, path: string): Promise<void> {
  const { error } = await admin.storage.from(SIGNATURES_BUCKET).remove([path]);
  if (error) logError("discard", error);
}

/** The image, or null when it is not there or it is not the one that was signed. */
export async function readSignature(session: Client, path: string): Promise<Uint8Array | null> {
  const { data, error } = await session.storage.from(SIGNATURES_BUCKET).download(path);
  if (error) {
    logError("download", error);
    return null;
  }
  const bytes = new Uint8Array(await data.arrayBuffer());
  if (path.endsWith(`-${sha256(bytes)}.webp`)) return bytes;
  console.error("signature: the file is not the one that was signed");
  return null;
}
