import { randomInt } from "node:crypto";

import { type SupabaseClient, createClient } from "@supabase/supabase-js";

/*
 * Test accounts on a LOCAL Supabase stack for the auth E2E suite (S4).
 *
 * The suite runs only when the three variables below are set in the process
 * environment AND point to a local stack (127.0.0.1 / localhost). It never touches a
 * remote project; without them (GitHub CI) it is skipped.
 *
 *   pnpm exec supabase start   # or: pnpm db:start
 *   pnpm exec supabase db reset --local
 *   NEXT_PUBLIC_SUPABASE_URL=<API_URL> NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY> \
 *   SUPABASE_SERVICE_ROLE_KEY=<SERVICE_ROLE_KEY> pnpm test:e2e
 *
 * (values from `pnpm exec supabase status -o json`; process variables win over the
 * `.env*` files, so the app under test talks to the same local stack).
 */

const INTERNAL_EMAIL_DOMAIN = "usuarios.somoslatinpro.com";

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

export async function createAccount(
  client: SupabaseClient,
  spec: { username: string; role: Role; status?: "active" | "inactive" },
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
    await client.auth.admin.deleteUser(account.id);
  }
}
