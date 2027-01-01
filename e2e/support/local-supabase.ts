import { randomInt } from "node:crypto";

import { type SupabaseClient, createClient } from "@supabase/supabase-js";

import { removeSignatures, seedSignature } from "./signature";

/*
 * Test accounts on a LOCAL Supabase stack for the auth E2E suite (S4).
 *
 * The suite runs only when the three variables below are set in the process
 * environment AND point to a local stack (127.0.0.1 / localhost). It never touches a
 * remote project; without them it is skipped. GitHub CI starts its own local stack and
 * fails if any test is skipped (scripts/no-skipped-tests-reporter.ts).
 *
 *   pnpm exec supabase start   # or: pnpm db:start
 *   pnpm exec supabase db reset --local
 *   NEXT_PUBLIC_SUPABASE_URL=<API_URL> NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY> \
 *   SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY> pnpm test:e2e
 *
 * (values from `pnpm exec supabase status -o json`; process variables win over the
 * `.env*` files, so the app under test talks to the same local stack).
 */

export const INTERNAL_EMAIL_DOMAIN = "usuarios.somoslatinpro.com";

export type Role = "admin" | "coach" | "athlete";

export type TestAccount = {
  id: string;
  username: string;
  password: string;
  role: Role;
  status: "active" | "inactive";
  firstName: string;
  firstSurname: string;
};

function localEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !serviceRole) return null;
  const host = new URL(url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") return null;
  return { url, serviceRole };
}

/** Why the auth suite is skipped, or null when it can run. */
export function localSupabaseSkipReason(): string | null {
  return localEnv()
    ? null
    : "Auth E2E needs a local Supabase: set NEXT_PUBLIC_SUPABASE_URL (127.0.0.1), NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.";
}

export function serviceClient(): SupabaseClient {
  const env = localEnv();
  if (!env) throw new Error("Local Supabase env is not set.");
  return createClient(env.url, env.serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Lowercase alphanumeric suffix, unique per run. */
export function runSuffix(): string {
  return `${Date.now().toString(36)}${randomInt(36 ** 3).toString(36)}`;
}

/** Random documentation-range IPv4 so each test has its own per-IP lockout bucket. */
export function randomIp(): string {
  return `198.51.${randomInt(256)}.${randomInt(1, 255)}`;
}

/**
 * Ids of the latest published version of each legal document kind (terms, data
 * policy), so an account onboarded here is current even after terms-version.spec.ts
 * published a newer version in an earlier run (S9).
 */
export async function latestLegalDocumentIds(client: SupabaseClient): Promise<string[]> {
  const { data, error } = await client
    .from("legal_documents")
    .select("id, kind, version")
    .in("kind", ["terms", "data_policy"])
    .not("published_at", "is", null)
    .order("version", { ascending: false });
  if (error) throw new Error(`legal_documents: ${error.message}`);
  const latest = new Map<string, string>();
  for (const row of data ?? []) if (!latest.has(row.kind)) latest.set(row.kind, row.id);
  return [...latest.values()];
}

/** Id of the text about photos and videos that is asked now to this athlete (ADR-0040). */
export async function currentImageDocumentId(client: SupabaseClient, athleteId: string): Promise<string> {
  const athlete = await client.from("profiles").select("is_minor").eq("id", athleteId).single();
  if (athlete.error) throw new Error(`profiles: ${athlete.error.message}`);
  const { data, error } = await client
    .from("legal_documents")
    .select("id")
    .eq("kind", athlete.data.is_minor ? "image_use_minor" : "image_use_adult")
    .not("published_at", "is", null)
    .order("version", { ascending: false })
    .limit(1)
    .single();
  if (error) throw new Error(`legal_documents: ${error.message}`);
  return data.id;
}

/** An answer about the photos and videos of an athlete, so the app does not ask her. */
export async function answerImageUse(client: SupabaseClient, athleteId: string, authorized: boolean) {
  const { error } = await client.from("image_authorizations").insert({
    profile_id: athleteId,
    legal_document_id: await currentImageDocumentId(client, athleteId),
    authorized,
    // The database drops what a guardian declares when the athlete is an adult.
    ...(authorized
      ? {
          signature_path: await seedSignature(client, athleteId),
          signature_method: "drawn",
          declaration_accepted: true,
          opinion_heard: true,
        }
      : {}),
  });
  if (error) throw new Error(`image_authorizations: ${error.message}`);
}

/**
 * Completes the first-login onboarding of an adult account (S9): accepts the latest
 * terms and data policy and, for athletes, answers about her photos and saves completed personal data, so the
 * account lands on its home after login.
 */
async function completeOnboarding(client: SupabaseClient, account: TestAccount) {
  const documentIds = await latestLegalDocumentIds(client);
  const consents = await client
    .from("consents")
    .insert(documentIds.map((id) => ({ profile_id: account.id, legal_document_id: id })));
  if (consents.error) throw new Error(`consents ${account.username}: ${consents.error.message}`);
  if (account.role !== "athlete") return;
  await answerImageUse(client, account.id, false);
  const personal = await client.from("personal_data").insert({
    profile_id: account.id,
    birth_date: "2000-01-01",
    address: "Calle E2E",
    neighborhood: "Centro",
    city: "Fusagasugá",
    emergency_name: "Contacto E2E",
    emergency_phone: "3000000000",
    completed_at: new Date().toISOString(),
  });
  if (personal.error) throw new Error(`personal_data ${account.username}: ${personal.error.message}`);
}

export async function createAccount(
  client: SupabaseClient,
  spec: {
    username: string;
    role: Role;
    status?: "active" | "inactive";
    /** Consents and (athletes) personal data already completed (S9). Default true. */
    onboarded?: boolean;
  },
): Promise<TestAccount> {
  const password = String(randomInt(10 ** 9, 10 ** 10));
  const created = await client.auth.admin.createUser({
    email: `${spec.username}@${INTERNAL_EMAIL_DOMAIN}`,
    password,
    email_confirm: true,
  });
  if (created.error || !created.data.user) {
    throw new Error(`createUser ${spec.username}: ${created.error?.message}`);
  }
  const account: TestAccount = {
    id: created.data.user.id,
    username: spec.username,
    password,
    role: spec.role,
    status: spec.status ?? "active",
    firstName: "Prueba",
    firstSurname: spec.role === "admin" ? "Admin" : spec.role === "coach" ? "Coach" : "Atleta",
  };
  const inserted = await client.from("profiles").insert({
    id: account.id,
    role: account.role,
    username: account.username,
    first_name: account.firstName,
    first_surname: account.firstSurname,
    doc_type: "CC",
    doc_number: password,
    is_minor: false,
    status: account.status,
    status_reason: account.status === "active" ? null : "E2E",
  });
  if (inserted.error) {
    await client.auth.admin.deleteUser(account.id);
    throw new Error(`profiles ${spec.username}: ${inserted.error.message}`);
  }
  if (spec.onboarded ?? true) {
    try {
      await completeOnboarding(client, account);
    } catch (error) {
      await client.auth.admin.deleteUser(account.id);
      throw error;
    }
  }
  return account;
}

/** Removes the accounts (profiles cascade) and every attempt of the given usernames. */
export async function cleanup(
  client: SupabaseClient,
  accounts: readonly TestAccount[],
  extraUsernames: readonly string[] = [],
) {
  const usernames = [...accounts.map((a) => a.username), ...extraUsernames];
  if (usernames.length) {
    await client.from("login_attempts").delete().in("username", usernames);
  }
  for (const account of accounts) {
    if (account.role === "athlete") await removeSignatures(client, account.id);
    await client.auth.admin.deleteUser(account.id);
  }
}
