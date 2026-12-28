import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { fetchAccountState } from "@/lib/auth/account";
import { generateUsername, internalEmailFor } from "@/lib/auth/username";
import type { Database } from "@/lib/supabase/database.types";

import {
  ATHLETE_MESSAGES,
  type AthleteInput,
  type CreateAthleteResult,
  athleteFieldErrors,
  parseAthleteForm,
} from "./schema";

/*
 * Admin creates an athlete (S7; ADR-0006, ADR-0007, ADR-0015, ADR-0021, ADR-0036).
 *
 * 1. The caller must be an active admin: session user (SSR client) + her own
 *    profiles row (RLS).
 * 2. Validate the input (same schema as the form) and that the discipline is active.
 * 3. Refuse a duplicate document type + number with a friendly result.
 * 4. Generate the username (ADR-0006) against profiles, create the Auth user with the
 *    internal email and password = document number (service role), then the profile
 *    (role athlete, is_minor = !isAdult), the enrollments and an `athlete.created`
 *    audit row (profiles has no audit trigger; enrollments do).
 * 5. Any failure after the Auth user exists deletes it (profile and enrollments
 *    cascade), so there is never a half-created account. A username taken by another
 *    admin in between (unique violation) retries with the next free one.
 *
 * The document number is the password: it is never logged nor returned.
 */

type Client = SupabaseClient<Database>;

export type AthleteClients = {
  /** Signed-in admin (anon key + cookies, RLS). */
  session: Client;
  /** Service role (bypasses RLS). */
  admin: Client;
};

export type { CreateAthleteResult };

const ERROR: CreateAthleteResult = { status: "error" };
const MAX_ATTEMPTS = 3;

type DbError = { code?: string; message: string };

/** Logs a failure without the input: the message is scrubbed of the document number. */
function logError(context: string, error: unknown, secret: string) {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as DbError).message)
      : String(error);
  const code =
    error && typeof error === "object" && "code" in error ? ` [${(error as DbError).code}]` : "";
  console.error(`createAthlete: ${context}${code}: ${message.replaceAll(secret, "***")}`);
}

/** Id of the signed-in user when she is an active admin (her own row, RLS); else null. */
export async function callerIsActiveAdmin(session: Client): Promise<string | null> {
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) return null;
  const account = await fetchAccountState(session, user.id);
  return account?.role === "admin" && account.status === "active" ? user.id : null;
}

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

async function documentExists(admin: Client, input: AthleteInput): Promise<boolean> {
  const { count, error } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("doc_type", input.docType)
    .eq("doc_number", input.docNumber);
  if (error) throw error;
  return (count ?? 0) > 0;
}

function isUniqueViolation(error: DbError, constraint: string) {
  return error.code === "23505" && error.message.includes(constraint);
}

type Attempt =
  | { kind: "created"; username: string }
  | { kind: "username-taken"; username: string }
  | { kind: "duplicate" }
  | { kind: "error" };

/** Deletes the Auth user just created (profile and enrollments cascade). */
async function rollback(admin: Client, userId: string) {
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    console.error(
      `createAthlete: rollback failed, delete the Auth user ${userId} by hand: ${error.message}`,
    );
  }
}

async function attemptCreate(
  admin: Client,
  input: AthleteInput,
  actorId: string,
  rejected: Set<string>,
): Promise<Attempt> {
  const secret = input.docNumber;
  const username = await generateUsername(input, async (candidate) => {
    if (rejected.has(candidate)) return true;
    const { count, error } = await admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("username", candidate);
    if (error) throw error;
    return (count ?? 0) > 0;
  });

  const created = await admin.auth.admin.createUser({
    email: internalEmailFor(username),
    password: input.docNumber,
    email_confirm: true,
    app_metadata: { role: "athlete" },
  });
  if (created.error || !created.data.user) {
    if (created.error?.code === "email_exists") return { kind: "username-taken", username };
    logError("auth user", created.error ?? "no user", secret);
    return { kind: "error" };
  }
  const userId = created.data.user.id;
  const isMinor = !input.isAdult;

  const profile = await admin.from("profiles").insert({
    id: userId,
    role: "athlete",
    username,
    first_name: input.firstName,
    second_name: input.secondName,
    first_surname: input.firstSurname,
    second_surname: input.secondSurname,
    doc_type: input.docType,
    doc_number: input.docNumber,
    is_minor: isMinor,
  });
  if (profile.error) {
    await rollback(admin, userId);
    if (isUniqueViolation(profile.error, "profiles_doc_unique")) return { kind: "duplicate" };
    if (isUniqueViolation(profile.error, "username")) return { kind: "username-taken", username };
    logError("profile", profile.error, secret);
    return { kind: "error" };
  }

  const enrollments = input.enrollments.map((enrollment) => ({
    athlete_id: userId,
    discipline_id: enrollment.disciplineId,
    modality: enrollment.modality,
    level: enrollment.level,
  }));
  if (enrollments.length) {
    const inserted = await admin.from("enrollments").insert(enrollments);
    if (inserted.error) {
      logError("enrollments", inserted.error, secret);
      await rollback(admin, userId);
      return { kind: "error" };
    }
  }

  const audit = await admin.from("audit_log").insert({
    actor_id: actorId,
    action: "athlete.created",
    entity: "profiles",
    entity_id: userId,
    details: {
      username,
      is_minor: isMinor,
      enrollments: enrollments.map(({ discipline_id, modality, level }) => ({
        discipline_id,
        modality,
        level,
      })),
    },
  });
  if (audit.error) {
    logError("audit", audit.error, secret);
    await rollback(admin, userId);
    return { kind: "error" };
  }

  return { kind: "created", username };
}

export async function createAthlete(
  values: unknown,
  { session, admin }: AthleteClients,
): Promise<CreateAthleteResult> {
  let actorId: string | null;
  try {
    actorId = await callerIsActiveAdmin(session);
  } catch (error) {
    logError("caller", error, "");
    return ERROR;
  }
  if (!actorId) return { status: "forbidden" };

  const parsed = parseAthleteForm(values);
  if (!parsed.success) {
    return { status: "invalid", fieldErrors: athleteFieldErrors(parsed.error) };
  }
  const input = parsed.data;

  try {
    const disciplineIds = input.enrollments.map((enrollment) => enrollment.disciplineId);
    if (disciplineIds.length && !(await disciplinesAreActive(admin, disciplineIds))) {
      return {
        status: "invalid",
        fieldErrors: { disciplineId: ATHLETE_MESSAGES.disciplineInactive },
      };
    }
    if (await documentExists(admin, input)) return { status: "duplicate" };

    const rejected = new Set<string>();
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const outcome = await attemptCreate(admin, input, actorId, rejected);
      if (outcome.kind === "created") return { status: "created", username: outcome.username };
      if (outcome.kind === "duplicate") return { status: "duplicate" };
      if (outcome.kind === "error") return ERROR;
      rejected.add(outcome.username);
    }
    console.error("createAthlete: no free username after retries");
    return ERROR;
  } catch (error) {
    logError("unexpected", error, input.docNumber);
    return ERROR;
  }
}
