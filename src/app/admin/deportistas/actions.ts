"use server";

import { revalidatePath } from "next/cache";

import type { AccountResult } from "@/lib/accounts/account-schema";
import { correctDocument } from "@/lib/accounts/correct-document";
import type { CorrectDocumentResult, DocumentFormValues } from "@/lib/accounts/document";
import type { AdditionalData } from "@/lib/athletes/additional-data";
import { correctAthleteContact } from "@/lib/athletes/correct-contact";
import { type AthleteClients, createAthlete } from "@/lib/athletes/create-athlete";
import { athleteProfilePath } from "@/lib/athletes/filters";
import {
  addEnrollment,
  cancelScheduledLevelChange,
  changeEnrollment,
  inactivateAthlete,
  reactivateAthlete,
  retireAthlete,
  setAthleteGroup,
  updateAthleteDetails,
} from "@/lib/athletes/manage-athlete";
import type {
  DetailsFormValues,
  EnrollmentChangeValues,
  EnrollmentFormValues,
  GroupFormValues,
  InactivateFormValues,
  ProfileActionResult,
  RetireFormValues,
} from "@/lib/athletes/profile-schema";
import type { AthleteFormValues, CreateAthleteResult } from "@/lib/athletes/schema";
import type { CancelResult, RequestResult } from "@/lib/guardians/change";
import { type GuardiansSeen, cancelChange, requestChange } from "@/lib/guardians/data";
import type { Seen } from "@/lib/onboarding/contact-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

/*
 * Server actions of the admin athlete screens (S7, S8). The caller is checked inside
 * each operation (active admin, never her own row), so calling an action directly is
 * safe too.
 */

async function clients(context: string): Promise<AthleteClients | null> {
  try {
    return { session: await createClient(), admin: createAdminClient() };
  } catch (error) {
    console.error(
      `${context}: Supabase is not configured: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
}

/** "Nueva deportista" (S7). */
export async function createAthleteAction(
  values: AthleteFormValues,
  additional: AdditionalData,
): Promise<CreateAthleteResult> {
  const supabase = await clients("createAthlete");
  return supabase ? createAthlete(values, supabase, additional) : { status: "error" };
}

/** Profile "Datos": names and "Es adulta" (S8). */
export async function updateAthleteDetailsAction(
  athleteId: string,
  values: DetailsFormValues,
): Promise<ProfileActionResult> {
  const supabase = await clients("manageAthlete");
  return supabase ? updateAthleteDetails(athleteId, values, supabase) : { status: "error" };
}

/** "Corregir documento" (L86). */
export async function correctAthleteDocumentAction(
  athleteId: string,
  values: DocumentFormValues,
): Promise<CorrectDocumentResult> {
  const supabase = await clients("correctDocument");
  if (!supabase) return { status: "error" };
  const result = await correctDocument(supabase.session, "athlete", athleteId, values);
  if (result.status === "saved") revalidatePath(athleteProfilePath(athleteId));
  return result;
}

/** "Corregir datos": contact, guardians or emergency contact, and how they were when the form opened (L96). */
export async function correctAthleteContactAction(
  athleteId: string,
  section: string,
  values: unknown,
  seen: Seen,
): Promise<AccountResult> {
  try {
    const result = await correctAthleteContact(await createClient(), athleteId, section, values, seen ?? null);
    if (result.status === "saved") revalidatePath(athleteProfilePath(athleteId));
    return result;
  } catch (error) {
    // Only the table or the function, and the code: never the data of a minor.
    console.error(`correctAthleteContact: ${error instanceof Error ? error.message : "unknown error"}`);
    return { status: "error" };
  }
}

/** "Cambiar acudiente principal": the change waits until the new guardian accepts the terms (L102). */
export async function requestGuardianChangeAction(
  athleteId: string,
  values: unknown,
  seen: GuardiansSeen,
): Promise<RequestResult> {
  try {
    const result = await requestChange(await createClient(), athleteId, values, seen);
    if (result.status === "saved") revalidatePath(athleteProfilePath(athleteId));
    return result;
  } catch (error) {
    console.error(`requestGuardianChange: ${error instanceof Error ? error.message : "unknown error"}`);
    return { status: "error" };
  }
}

/** "Cancelar cambio" of the main guardian, while nobody has accepted it (L102). */
export async function cancelGuardianChangeAction(athleteId: string, changeId: string): Promise<CancelResult> {
  try {
    const result = await cancelChange(await createClient(), changeId);
    revalidatePath(athleteProfilePath(athleteId));
    return result;
  } catch (error) {
    console.error(`cancelGuardianChange: ${error instanceof Error ? error.message : "unknown error"}`);
    return { status: "error" };
  }
}

/** Profile "Plan y nivel": add a modality (S8). */
export async function addEnrollmentAction(
  athleteId: string,
  values: EnrollmentFormValues,
): Promise<ProfileActionResult> {
  const supabase = await clients("manageAthlete");
  return supabase ? addEnrollment(athleteId, values, supabase) : { status: "error" };
}

/** "Cambiar nivel" (S8). */
export async function changeEnrollmentAction(
  athleteId: string,
  enrollmentId: string,
  values: EnrollmentChangeValues,
): Promise<ProfileActionResult> {
  const supabase = await clients("manageAthlete");
  return supabase ? changeEnrollment(athleteId, enrollmentId, values, supabase) : { status: "error" };
}

/** Group of one enrollment (P5, ADR-0037 L59). */
export async function setAthleteGroupAction(
  athleteId: string,
  values: GroupFormValues,
): Promise<ProfileActionResult> {
  const supabase = await clients("manageAthlete");
  return supabase ? setAthleteGroup(athleteId, values, supabase) : { status: "error" };
}

/** "Historial de nivel" → "Cancelar cambio" on a "Programado" entry (S11). */
export async function cancelScheduledLevelChangeAction(
  athleteId: string,
  entryId: string,
): Promise<ProfileActionResult> {
  const supabase = await clients("manageAthlete");
  return supabase ? cancelScheduledLevelChange(athleteId, entryId, supabase) : { status: "error" };
}

/** "Pasar a Inactiva" (S8). */
export async function inactivateAthleteAction(
  athleteId: string,
  values: InactivateFormValues,
): Promise<ProfileActionResult> {
  const supabase = await clients("manageAthlete");
  return supabase ? inactivateAthlete(athleteId, values, supabase) : { status: "error" };
}

/** "Retirar deportista" (S8). */
export async function retireAthleteAction(
  athleteId: string,
  values: RetireFormValues,
): Promise<ProfileActionResult> {
  const supabase = await clients("manageAthlete");
  return supabase ? retireAthlete(athleteId, values, supabase) : { status: "error" };
}

/** "Reactivar deportista" (S8). */
export async function reactivateAthleteAction(athleteId: string): Promise<ProfileActionResult> {
  const supabase = await clients("manageAthlete");
  return supabase ? reactivateAthlete(athleteId, supabase) : { status: "error" };
}
