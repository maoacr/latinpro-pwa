import { randomInt } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

/*
 * Helpers for the admin athlete E2E suite (S7) on the LOCAL Supabase stack (see
 * local-supabase.ts). Athletes created through the UI are found by document and
 * removed with their Auth user (profile and enrollments cascade).
 */

/** Lowercase letters only (names must contain letters; usernames drop digits). */
export function letterSuffix(length = 6): string {
  return Array.from({ length }, () => String.fromCharCode(97 + randomInt(26))).join("");
}

/** Random 10-digit document number, unique enough per run. */
export function randomDocument(): string {
  return String(randomInt(10 ** 9, 10 ** 10));
}

export type CreatedAthlete = {
  id: string;
  username: string;
  role: string;
  is_minor: boolean;
  doc_type: string;
  enrollments: Array<{ modality: string; level: number | null }>;
};

export async function findByDocument(
  client: SupabaseClient,
  docType: "CC" | "TI",
  docNumber: string,
): Promise<CreatedAthlete | null> {
  const { data, error } = await client
    .from("profiles")
    .select("id, username, role, is_minor, doc_type, enrollments(modality, level)")
    .eq("doc_type", docType)
    .eq("doc_number", docNumber)
    .maybeSingle();
  if (error) throw new Error(`profiles: ${error.message}`);
  return data as CreatedAthlete | null;
}

export async function auditActions(client: SupabaseClient, entityId: string): Promise<string[]> {
  const { data, error } = await client
    .from("audit_log")
    .select("action")
    .eq("entity", "profiles")
    .eq("entity_id", entityId);
  if (error) throw new Error(`audit_log: ${error.message}`);
  return (data ?? []).map((row) => row.action as string);
}

/** Deletes the athletes created with these documents and their login attempts. */
export async function cleanupDocuments(
  client: SupabaseClient,
  documents: ReadonlyArray<{ docType: "CC" | "TI"; docNumber: string }>,
) {
  for (const { docType, docNumber } of documents) {
    const athlete = await findByDocument(client, docType, docNumber);
    if (!athlete) continue;
    await client.from("login_attempts").delete().eq("username", athlete.username);
    await client.auth.admin.deleteUser(athlete.id);
  }
}
