import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  type AccountClients,
  callerIsActiveAdmin,
  logAccountError,
  provisionAccount,
} from "@/lib/accounts/provision-account";
import { type TrainingScope, sameScope } from "@/lib/groups/options";
import type { Database } from "@/lib/supabase/database.types";

import {
  ATHLETE_MESSAGES,
  type CreateAthleteResult,
  athleteFieldErrors,
  parseAthleteForm,
} from "./schema";

/*
 * Admin creates an athlete (S7; ADR-0006, ADR-0007, ADR-0015, ADR-0021, ADR-0036).
 *
 * 1. The caller must be an active admin: session user (SSR client) + her own
 *    profiles row (RLS).
 * 2. Validate the input (same schema as the form), that the discipline is active and
 *    that the group, when given, is of that discipline, modality and level.
 * 3. `provisionAccount` creates the account (role athlete, is_minor = !isAdult) with
 *    its enrollments, her group from today (ADR-0037 L59) and an `athlete.created` audit
 *    row, or nothing at all.
 */

type Client = SupabaseClient<Database>;

export type AthleteClients = AccountClients;

export type { CreateAthleteResult };
export { callerIsActiveAdmin };

const ERROR: CreateAthleteResult = { status: "error" };
const LOG_PREFIX = "createAthlete";

/** Whether every given discipline exists and is active (ADR-0008). */
export async function disciplinesAreActive(admin: Client, ids: string[]): Promise<boolean> {
  const { data, error } = await admin
    .from("disciplines")
    .select("id")
    .in("id", ids)
    .eq("active", true);
  if (error) throw error;
  return new Set((data ?? []).map((row) => row.id)).size === new Set(ids).size;
}

/** Whether the group exists and trains exactly that discipline, modality and level. */
async function groupMatches(admin: Client, groupId: string, scope: TrainingScope): Promise<boolean> {
  const { data, error } = await admin
    .from("groups")
    .select("discipline_id, modality, level")
    .eq("id", groupId)
    .maybeSingle();
  if (error) throw error;
  return !!data && sameScope({ disciplineId: data.discipline_id, modality: data.modality, level: data.level }, scope);
}

export async function createAthlete(
  values: unknown,
  { session, admin }: AthleteClients,
): Promise<CreateAthleteResult> {
  let actorId: string | null;
  try {
    actorId = await callerIsActiveAdmin(session);
  } catch (error) {
    logAccountError(LOG_PREFIX, "caller", error, "");
    return ERROR;
  }
  if (!actorId) return { status: "forbidden" };

  const parsed = parseAthleteForm(values);
  if (!parsed.success) {
    return { status: "invalid", fieldErrors: athleteFieldErrors(parsed.error) };
  }
  const { enrollments, groupId, isAdult, ...identity } = parsed.data;

  try {
    const disciplineIds = enrollments.map((enrollment) => enrollment.disciplineId);
    if (disciplineIds.length && !(await disciplinesAreActive(admin, disciplineIds))) {
      return {
        status: "invalid",
        fieldErrors: { disciplineId: ATHLETE_MESSAGES.disciplineInactive },
      };
    }
    if (groupId && !(await groupMatches(admin, groupId, enrollments[0]))) {
      return { status: "invalid", fieldErrors: { groupId: ATHLETE_MESSAGES.groupMismatch } };
    }
  } catch (error) {
    logAccountError(LOG_PREFIX, "discipline and group", error, identity.docNumber);
    return ERROR;
  }

  const rows = enrollments.map(({ disciplineId, modality, level }) => ({
    discipline_id: disciplineId,
    modality,
    level,
  }));

  const result = await provisionAccount(admin, {
    role: "athlete",
    isMinor: !isAdult,
    identity,
    actorId,
    logPrefix: LOG_PREFIX,
    audit: { action: "athlete.created", details: { enrollments: rows, ...(groupId ? { group_id: groupId } : {}) } },
    insertRelated: async (userId) => {
      if (!rows.length) return null;
      const { error } = await admin
        .from("enrollments")
        .insert(rows.map((row) => ({ athlete_id: userId, ...row })));
      if (error) return { context: "enrollments", error };
      if (!groupId) return null;
      // With the admin's own session: the function checks her role and records who did it.
      const assigned = await session.rpc("set_athlete_group", { p_athlete_id: userId, p_group_id: groupId });
      return assigned.error ? { context: "group", error: assigned.error } : null;
    },
  });
  return result.status === "created" ? { status: "created", username: result.username } : result;
}
