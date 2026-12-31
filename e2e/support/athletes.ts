import { randomInt } from "node:crypto";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { DocType } from "../../src/lib/accounts/doc-types";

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
  docType: DocType,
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
    .eq("entity_id", entityId)
    .order("id");
  if (error) throw new Error(`audit_log: ${error.message}`);
  return (data ?? []).map((row) => row.action as string);
}

/** Deletes the athletes created with these documents and their login attempts. */
export async function cleanupDocuments(
  client: SupabaseClient,
  documents: ReadonlyArray<{ docType: DocType; docNumber: string }>,
) {
  for (const { docType, docNumber } of documents) {
    const athlete = await findByDocument(client, docType, docNumber);
    if (!athlete) continue;
    await client.from("login_attempts").delete().eq("username", athlete.username);
    await client.auth.admin.deleteUser(athlete.id);
  }
}

/* Admin athlete profile suite (S8). */

export type StoredProfile = {
  first_name: string;
  is_minor: boolean;
  status: string;
  status_reason: string | null;
  status_reason_kind: string | null;
  enrollments: Array<{ id: string; modality: string; level: number | null }>;
};

export async function readProfile(client: SupabaseClient, id: string): Promise<StoredProfile> {
  const { data, error } = await client
    .from("profiles")
    .select("first_name, is_minor, status, status_reason, status_reason_kind, enrollments(id, modality, level)")
    .eq("id", id)
    .single();
  if (error) throw new Error(`profiles: ${error.message}`);
  return data as StoredProfile;
}

/** Active "Gimnasia artística" enrollment for a test athlete (service role). */
export async function enrollAthlete(
  client: SupabaseClient,
  athleteId: string,
  enrollment: { modality: "competitive" | "recreational"; level: number | null },
) {
  const discipline = await client
    .from("disciplines")
    .select("id")
    .eq("name", "Gimnasia artística")
    .single();
  if (discipline.error) throw new Error(`disciplines: ${discipline.error.message}`);
  const { error } = await client.from("enrollments").insert({
    athlete_id: athleteId,
    discipline_id: discipline.data.id,
    ...enrollment,
  });
  if (error) throw new Error(`enrollments: ${error.message}`);
}

/* Status reasons and level history suite (S10). */

export type StoredLevelEntry = {
  modality: string;
  level: number | null;
  effective_from: string;
  created_by: string | null;
};

/** Level history of the athlete's enrollments, oldest effective date first. */
export async function readLevelHistory(client: SupabaseClient, athleteId: string): Promise<StoredLevelEntry[]> {
  const { data, error } = await client
    .from("enrollment_level_history")
    .select("modality, level, effective_from, created_by, enrollments!inner(athlete_id)")
    .eq("enrollments.athlete_id", athleteId)
    .order("effective_from")
    .order("created_at");
  if (error) throw new Error(`enrollment_level_history: ${error.message}`);
  return (data ?? []).map(({ modality, level, effective_from, created_by }) => ({
    modality,
    level,
    effective_from,
    created_by,
  })) as StoredLevelEntry[];
}

/**
 * Moves the athlete's registration (profile created_at) and the initial history entry
 * of her enrollments back to `date`, as if she had been registered and enrolled then,
 * so a backdated change after it becomes current ("Aplica desde" is never earlier than
 * the registration date, S11).
 */
export async function backdateEnrollment(client: SupabaseClient, athleteId: string, date: string) {
  const registered = await client
    .from("profiles")
    .update({ created_at: `${date}T12:00:00-05:00` })
    .eq("id", athleteId);
  if (registered.error) throw new Error(`profiles: ${registered.error.message}`);
  const enrollments = await client.from("enrollments").select("id").eq("athlete_id", athleteId);
  if (enrollments.error) throw new Error(`enrollments: ${enrollments.error.message}`);
  const ids = (enrollments.data ?? []).map((row) => row.id as string);
  const { error } = await client
    .from("enrollment_level_history")
    .update({ effective_from: date })
    .in("enrollment_id", ids)
    .is("created_by", null);
  if (error) throw new Error(`enrollment_level_history: ${error.message}`);
}

/** Scheduled ("Programado") level entry recorded by `adminId` (service role, S11). */
export async function scheduleLevel(
  client: SupabaseClient,
  athleteId: string,
  entry: { level: number; effectiveFrom: string; adminId: string },
) {
  const enrollment = await client
    .from("enrollments")
    .select("id")
    .eq("athlete_id", athleteId)
    .eq("modality", "competitive")
    .single();
  if (enrollment.error) throw new Error(`enrollments: ${enrollment.error.message}`);
  const { error } = await client.from("enrollment_level_history").insert({
    enrollment_id: enrollment.data.id,
    modality: "competitive",
    level: entry.level,
    effective_from: entry.effectiveFrom,
    created_by: entry.adminId,
  });
  if (error) throw new Error(`enrollment_level_history: ${error.message}`);
}

/** "15 de enero de 2020" for YYYY-MM-DD, as the profile writes dates. */
export function spanishDate(isoDate: string): string {
  return new Intl.DateTimeFormat("es-CO", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

/** Puts the athlete back to Activa without a reason (service role). */
export async function reactivate(client: SupabaseClient, athleteId: string) {
  const { error } = await client
    .from("profiles")
    .update({ status: "active", status_reason_kind: null, status_reason: null })
    .eq("id", athleteId);
  if (error) throw new Error(`profiles: ${error.message}`);
}

/** Today + `days` in Bogotá as YYYY-MM-DD. */
export function bogotaDate(days = 0): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + days * 86_400_000));
}
