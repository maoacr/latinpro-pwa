import type { SupabaseClient } from "@supabase/supabase-js";

import { JPEG_WITH_GPS } from "../../src/lib/photos/fixtures";
import { PHOTOS_BUCKET } from "../../src/lib/photos/photo";

/* Profile photos on the LOCAL Supabase stack (see local-supabase.ts). */

/** A photo as a phone would give it, with an invented location inside. */
export const PHOTO_FILE = {
  name: "foto.jpg",
  mimeType: "image/jpeg",
  buffer: Buffer.from(JPEG_WITH_GPS, "base64"),
};

/** Paths of the files in the owner's folder. */
export async function photoObjects(client: SupabaseClient, profileId: string): Promise<string[]> {
  const { data, error } = await client.storage.from(PHOTOS_BUCKET).list(profileId);
  if (error) throw new Error(`${PHOTOS_BUCKET}: ${error.message}`);
  return (data ?? []).map((object) => `${profileId}/${object.name}`);
}

export async function removePhotos(client: SupabaseClient, profileIds: readonly string[]) {
  for (const id of profileIds) {
    const paths = await photoObjects(client, id);
    if (paths.length) await client.storage.from(PHOTOS_BUCKET).remove(paths);
  }
}
