import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { fetchAccountState } from "@/lib/auth/account";
import type { AppRole } from "@/lib/auth/roles";
import { generateUsername, internalEmailFor } from "@/lib/auth/username";
import type { Database, Json } from "@/lib/supabase/database.types";

import type { AccountIdentity } from "./identity-schema";

/*
 * Creates an account on behalf of an admin, for any role (ADR-0006, ADR-0007,
 * ADR-0015, ADR-0036). The role modules (athletes, coaches) check the caller, validate
 * their own form and describe what is specific to them; everything an account needs is
 * done once here:
 *
 * 1. Refuse a duplicate document type + number with a friendly result.
 * 2. Generate the username (ADR-0006) against profiles, create the Auth user with the
 *    internal email and password = document number (service role), then the profile, the
 *    rows of the role (`insertRelated`) and one audit row (profiles has no audit trigger).
 * 3. Any failure after the Auth user exists deletes it (its rows cascade), so there is
 *    never a half-created account. A username taken by another admin in between (unique
 *    violation) retries with the next free one.
 *
 * The document number is the password: it is never logged nor returned.
 */

type Client = SupabaseClient<Database>;

export type AccountClients = {
  /** Signed-in admin (anon key + cookies, RLS). */
  session: Client;
  /** Service role (bypasses RLS). */
  admin: Client;
};

type DbError = { code?: string; message: string };

export type AccountSpec = {
  role: AppRole;
  isMinor: boolean;
  identity: AccountIdentity;
  /** Admin who creates the account. */
  actorId: string;
  /** Prefix of every log line, e.g. "createAthlete". */
  logPrefix: string;
  audit: { action: string; details: Record<string, Json> };
  /** Inserts the rows that belong to the role; a failure rolls the account back. */
  insertRelated?: (userId: string) => Promise<{ context: string; error: DbError } | null>;
};

export type ProvisionResult =
  | { status: "created"; username: string; userId: string }
  | { status: "duplicate" }
  | { status: "error" };

const ERROR: ProvisionResult = { status: "error" };
const MAX_ATTEMPTS = 3;

/** Logs a failure without the input: the message is scrubbed of the document number. */
export function logAccountError(prefix: string, context: string, error: unknown, secret: string) {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as DbError).message)
      : String(error);
  const code =
    error && typeof error === "object" && "code" in error ? ` [${(error as DbError).code}]` : "";
  const safe = secret ? message.replaceAll(secret, "***") : message;
  console.error(`${prefix}: ${context}${code}: ${safe}`);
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

async function documentExists(admin: Client, identity: AccountIdentity): Promise<boolean> {
  const { count, error } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("doc_type", identity.docType)
    .eq("doc_number", identity.docNumber);
  if (error) throw error;
  return (count ?? 0) > 0;
}

async function usernameExists(admin: Client, username: string): Promise<boolean> {
  const { count, error } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("username", username);
  if (error) throw error;
  return (count ?? 0) > 0;
}

function isUniqueViolation(error: DbError, constraint: string) {
  return error.code === "23505" && error.message.includes(constraint);
}

/** Deletes the Auth user just created (its profile and related rows cascade). */
async function rollback(admin: Client, userId: string, logPrefix: string) {
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    console.error(
      `${logPrefix}: rollback failed, delete the Auth user ${userId} by hand: ${error.message}`,
    );
  }
}

type Attempt = ProvisionResult | { status: "username-taken"; username: string };

async function attemptProvision(
  admin: Client,
  spec: AccountSpec,
  rejected: ReadonlySet<string>,
): Promise<Attempt> {
  const { identity, logPrefix } = spec;
  const fail = (context: string, error: unknown): Attempt => {
    logAccountError(logPrefix, context, error, identity.docNumber);
    return ERROR;
  };

  const username = await generateUsername(
    identity,
    async (candidate) => rejected.has(candidate) || usernameExists(admin, candidate),
  );

  const created = await admin.auth.admin.createUser({
    email: internalEmailFor(username),
    password: identity.docNumber,
    email_confirm: true,
    app_metadata: { role: spec.role },
  });
  if (created.error || !created.data.user) {
    if (created.error?.code === "email_exists") return { status: "username-taken", username };
    return fail("auth user", created.error ?? "no user");
  }
  const userId = created.data.user.id;

  const profile = await admin.from("profiles").insert({
    id: userId,
    role: spec.role,
    username,
    first_name: identity.firstName,
    second_name: identity.secondName,
    first_surname: identity.firstSurname,
    second_surname: identity.secondSurname,
    doc_type: identity.docType,
    doc_number: identity.docNumber,
    is_minor: spec.isMinor,
  });
  if (profile.error) {
    await rollback(admin, userId, logPrefix);
    if (isUniqueViolation(profile.error, "profiles_doc_unique")) return { status: "duplicate" };
    if (isUniqueViolation(profile.error, "username")) return { status: "username-taken", username };
    return fail("profile", profile.error);
  }

  const related = await spec.insertRelated?.(userId);
  if (related) {
    await rollback(admin, userId, logPrefix);
    return fail(related.context, related.error);
  }

  const audit = await admin.from("audit_log").insert({
    actor_id: spec.actorId,
    action: spec.audit.action,
    entity: "profiles",
    entity_id: userId,
    details: { username, is_minor: spec.isMinor, ...spec.audit.details },
  });
  if (audit.error) {
    await rollback(admin, userId, logPrefix);
    return fail("audit", audit.error);
  }

  return { status: "created", username, userId };
}

/** Creates the account described by `spec`. The caller must have been checked already. */
export async function provisionAccount(admin: Client, spec: AccountSpec): Promise<ProvisionResult> {
  try {
    if (await documentExists(admin, spec.identity)) return { status: "duplicate" };

    const rejected = new Set<string>();
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const outcome = await attemptProvision(admin, spec, rejected);
      if (outcome.status !== "username-taken") return outcome;
      rejected.add(outcome.username);
    }
    console.error(`${spec.logPrefix}: no free username after retries`);
    return ERROR;
  } catch (error) {
    logAccountError(spec.logPrefix, "unexpected", error, spec.identity.docNumber);
    return ERROR;
  }
}
