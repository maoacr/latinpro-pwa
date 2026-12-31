import "server-only";

import { randomUUID } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { AccountClients } from "@/lib/accounts/provision-account";
import type { Database } from "@/lib/supabase/database.types";

import { PHOTOS_BUCKET, PHOTO_MAX_BYTES, type PhotoResult } from "./photo";
import { sanitizePhoto } from "./sanitize";

/*
 * Profile photos in the private bucket profile-photos (ADR-0014, ADR-0022, ADR-0035).
 *
 * Nobody writes to the bucket with a client key: the server checks and cleans the file
 * and uploads it with the service role, and set_profile_photo() links it with the
 * caller's own session, so the database decides who may change whose photo. Reading uses
 * the caller's session too (storage policy: her own, or an active admin).
 *
 * Replacing or removing a photo empties the rest of the owner's folder, so nothing that
 * is no longer shown is kept. Logs carry only error names and codes: never a path, a link
 * or a name.
 */

type Client = SupabaseClient<Database>;

/** Life of a link: the time to open a list and scroll it. Expired links show initials. */
export const PHOTO_URL_SECONDS = 300;

function logError(context: string, error: { name?: string; code?: string }) {
  console.error(`profile photo: ${context} ${error.code ?? error.name ?? "unknown"}`);
}

async function linkPhoto(session: Client, profileId: string, path?: string): Promise<PhotoResult> {
  const { error } = await session.rpc("set_profile_photo", { p_profile_id: profileId, p_path: path });
  if (!error) return { status: "saved" };
  if (error.code === "42501") return { status: "forbidden" };
  logError("link", error);
  return { status: "error" };
}

/** Deletes every file of the owner except `keep`; false when something may be left. */
async function emptyFolder(admin: Client, profileId: string, keep?: string): Promise<boolean> {
  const bucket = admin.storage.from(PHOTOS_BUCKET);
  const { data, error } = await bucket.list(profileId);
  if (error) {
    logError("list", error);
    return false;
  }
  const paths = data.map((file) => `${profileId}/${file.name}`).filter((path) => path !== keep);
  if (!paths.length) return true;
  const removed = await bucket.remove(paths);
  if (removed.error) logError("delete", removed.error);
  return !removed.error;
}

/** Sets or replaces a photo. The caller must be the signed-in user of `session`. */
export async function saveProfilePhoto(
  { session, admin }: AccountClients,
  profileId: string,
  file: unknown,
): Promise<PhotoResult> {
  if (!(file instanceof Blob) || file.size > PHOTO_MAX_BYTES) return { status: "invalid" };
  const photo = sanitizePhoto(new Uint8Array(await file.arrayBuffer()));
  if (!photo) return { status: "invalid" };

  const path = `${profileId}/${randomUUID()}.${photo.extension}`;
  const bucket = admin.storage.from(PHOTOS_BUCKET);
  const uploaded = await bucket.upload(path, photo.bytes, {
    contentType: photo.type,
    // No cache keeps the file longer than the link that opened it.
    cacheControl: String(PHOTO_URL_SECONDS),
    upsert: false,
  });
  if (uploaded.error) {
    logError("upload", uploaded.error);
    return { status: "error" };
  }

  const linked = await linkPhoto(session, profileId, path);
  if (linked.status !== "saved") {
    const removed = await bucket.remove([path]);
    if (removed.error) logError("discard", removed.error);
    return linked;
  }
  // The new photo is already saved; a file left behind goes with the next change.
  await emptyFolder(admin, profileId, path);
  return linked;
}

/** Removes the photo and its file. Trying again after an error finishes the job. */
export async function removeProfilePhoto(
  { session, admin }: AccountClients,
  profileId: string,
): Promise<PhotoResult> {
  const unlinked = await linkPhoto(session, profileId);
  if (unlinked.status !== "saved") return unlinked;
  return (await emptyFolder(admin, profileId)) ? unlinked : { status: "error" };
}

/** The files of an account that was deleted. A failure is logged: nobody can open them. */
export async function deleteProfilePhotos(admin: Client, profileId: string): Promise<void> {
  await emptyFolder(admin, profileId);
}

/** Short-lived links by path. A photo that cannot be signed is left out (initials). */
export async function signPhotoUrls(
  client: Client,
  paths: ReadonlyArray<string | null | undefined>,
): Promise<ReadonlyMap<string, string>> {
  const existing = paths.filter((path) => path != null);
  if (!existing.length) return new Map();
  const { data, error } = await client.storage.from(PHOTOS_BUCKET).createSignedUrls(existing, PHOTO_URL_SECONDS);
  if (error) {
    logError("sign", error);
    return new Map();
  }
  return new Map(data.flatMap(({ path, signedUrl }) => (path && signedUrl ? [[path, signedUrl] as const] : [])));
}

export async function signPhotoUrl(client: Client, path: string | null): Promise<string | null> {
  return path === null ? null : ((await signPhotoUrls(client, [path])).get(path) ?? null);
}
