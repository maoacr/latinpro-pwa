"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { loginInputSchema, type LoginResult } from "@/components/auth/login-schema";
import { fetchAccountState } from "@/lib/auth/account";
import { clientIpFrom } from "@/lib/auth/client-ip";
import { evaluateLockout, lockoutWindowStart, type LoginAttempt } from "@/lib/auth/lockout";
import {
  fetchRecentAttempts,
  recordAttempt,
  type RecentAttempts,
} from "@/lib/auth/login-attempts";
import { pendingOnboardingPath } from "@/lib/auth/access";
import { LOGIN_PATH, homeForRole } from "@/lib/auth/roles";
import { loadLockoutConfig } from "@/lib/catalog/lockout-settings";
import { internalEmailFor, normalizeUsername } from "@/lib/auth/username";
import { createAdminClient } from "@/lib/supabase/admin";
import { IMAGE_LATER_COOKIE } from "@/lib/image-use/later";
import type { Database } from "@/lib/supabase/database.types";
import { fetchOnboardingState } from "@/lib/onboarding/state";
import { createClient } from "@/lib/supabase/server";

/*
 * Login and logout server actions (S4; ADR-0006, ADR-0007, ADR-0015).
 *
 * Login flow: validate -> normalize username -> lockout check (service role) ->
 * Supabase Auth with the internal email (SSR client, sets the session cookies) ->
 * record the attempt -> reject inactive/retired accounts -> redirect to the pending
 * first-login step (S9) or, when the onboarding is done, to the role home.
 * The password is only passed to Supabase Auth: never stored, returned or logged.
 */

type Client = SupabaseClient<Database>;

type SignInOutcome =
  | { kind: "ok"; userId: string }
  | { kind: "invalid" }
  | { kind: "unavailable" };

const UNAVAILABLE: LoginResult = { status: "unavailable" };
const INVALID: LoginResult = { status: "invalid" };

function isCredentialError(error: { status?: number; code?: string }) {
  return error.code === "invalid_credentials" || error.status === 400;
}

async function signIn(
  supabase: Client,
  username: string,
  password: string,
): Promise<SignInOutcome> {
  let email: string;
  try {
    email = internalEmailFor(username);
  } catch {
    // Not a possible username: fail like a wrong password, without calling Auth.
    return { kind: "invalid" };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return isCredentialError(error) ? { kind: "invalid" } : { kind: "unavailable" };
    if (!data.user) return { kind: "unavailable" };
    return { kind: "ok", userId: data.user.id };
  } catch {
    return { kind: "unavailable" };
  }
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

async function signOutQuietly(supabase: Client) {
  try {
    await supabase.auth.signOut();
  } catch {
    // The session cookies are cleared by the next proxy pass anyway.
  }
}

export async function login(input: unknown): Promise<LoginResult> {
  const parsed = loginInputSchema.safeParse(input);
  if (!parsed.success) return INVALID;

  const username = normalizeUsername(parsed.data.username);
  const { password } = parsed.data;
  const ip = clientIpFrom(await headers());
  const now = new Date();

  let admin: Client;
  let supabase: Client;
  try {
    admin = createAdminClient();
    supabase = await createClient();
  } catch (error) {
    console.error(`login: Supabase is not configured: ${errorMessage(error)}`);
    return UNAVAILABLE;
  }

  // Lockout values from settings (S6); defaults from lockout-config when missing.
  const config = await loadLockoutConfig(admin);

  let recent: RecentAttempts;
  try {
    recent = await fetchRecentAttempts(
      admin,
      { username, ip, since: lockoutWindowStart(now, config) },
      config,
    );
  } catch (error) {
    // Fail closed: without the attempts the lockout cannot be enforced.
    console.error(`login: ${errorMessage(error)}`);
    return UNAVAILABLE;
  }

  async function record(success: boolean) {
    try {
      await recordAttempt(admin, { username, ip, success });
    } catch (error) {
      console.error(`login: ${errorMessage(error)}`);
    }
  }

  const before = evaluateLockout({ ...recent, now, config });
  if (before.locked) {
    await record(false);
    return { status: "locked", minutes: before.minutes };
  }

  const outcome = await signIn(supabase, username, password);
  if (outcome.kind === "unavailable") return UNAVAILABLE;

  if (outcome.kind === "invalid") {
    await record(false);
    const failure: LoginAttempt = { at: now, success: false };
    const after = evaluateLockout({
      usernameAttempts: [...recent.usernameAttempts, failure],
      ipAttempts: ip ? [...recent.ipAttempts, failure] : recent.ipAttempts,
      now,
      config,
    });
    return after.locked ? { status: "locked", minutes: after.minutes } : INVALID;
  }

  let account: Awaited<ReturnType<typeof fetchAccountState>>;
  try {
    account = await fetchAccountState(supabase, outcome.userId);
  } catch (error) {
    console.error(`login: ${errorMessage(error)}`);
    await signOutQuietly(supabase);
    return UNAVAILABLE;
  }

  if (!account) {
    await signOutQuietly(supabase);
    await record(false);
    return INVALID;
  }

  if (account.status !== "active") {
    await signOutQuietly(supabase);
    await record(false);
    return { status: "inactive" };
  }

  await record(true);

  // The destination is decided here so the address bar matches what is rendered; the
  // proxy repeats the gate for every later request (S9).
  let onboarding: Awaited<ReturnType<typeof fetchOnboardingState>>;
  try {
    onboarding = await fetchOnboardingState(supabase, outcome.userId);
  } catch (error) {
    console.error(`login: ${errorMessage(error)}`);
    await signOutQuietly(supabase);
    return UNAVAILABLE;
  }

  // Whoever postponed the answer about photos and videos is asked again on each login (ADR-0040).
  (await cookies()).delete(IMAGE_LATER_COOKIE);
  redirect(pendingOnboardingPath({ role: account.role, ...onboarding }) ?? homeForRole(account.role));
}

/** "Cerrar sesión" confirmation: ends the session and goes back to /login. */
export async function logout(): Promise<void> {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Already signed out or unreachable: the cookies are cleared by the proxy.
  }
  redirect(LOGIN_PATH);
}
